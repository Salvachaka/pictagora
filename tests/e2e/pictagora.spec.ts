import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { name: 'mobile-375x667', width: 375, height: 667 },
  { name: 'iphone16-promax-440x956', width: 440, height: 956 },
  { name: 'ipad-portrait-768x1024', width: 768, height: 1024 },
  { name: 'ipad-landscape-1024x768', width: 1024, height: 768 },
  { name: 'desktop-1440x900', width: 1440, height: 900 },
];

test.describe('Pictagora E2E — Responsividad, Guest-First, Offline, Sync y Accesibilidad', () => {
  for (const vp of VIEWPORTS) {
    test(`renders without horizontal overflow or overlapping toolbar controls on ${vp.name}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');
      await expect(page.getByRole('grid')).toBeVisible();

      const metrics = await page.evaluate(() => {
        const navButtons = Array.from(document.querySelectorAll('nav button'))
          .map((el) => {
            const r = el.getBoundingClientRect();
            return {
              label: el.getAttribute('aria-label') || el.textContent?.trim() || '',
              left: r.left,
              right: r.right,
              top: r.top,
              bottom: r.bottom,
              width: r.width,
              height: r.height,
            };
          })
          .filter((r) => r.width > 0 && r.height > 0);

        const overlaps: string[] = [];
        for (let i = 0; i < navButtons.length; i++) {
          for (let j = i + 1; j < navButtons.length; j++) {
            const a = navButtons[i];
            const b = navButtons[j];
            const xOverlap = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const yOverlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (xOverlap > 1 && yOverlap > 1) {
              overlaps.push(`${a.label} <-> ${b.label}`);
            }
          }
        }

        return {
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          visibleNavCount: navButtons.length,
          overlaps,
        };
      });

      expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
      expect(metrics.visibleNavCount).toBeGreaterThanOrEqual(5);
      expect(metrics.overlaps).toEqual([]);
    });
  }

  test('Guest-First flow: build phrase, edit cell, reload & persist in IndexedDB, plus offline', async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/');

    // Build sentence directly without login
    await page.locator('[data-cell-id="core-yo"]').click();
    await page.locator('[data-cell-id="core-quiero"]').click();
    await page.locator('[data-cell-id="nav-comida"]').click();
    await page.locator('[data-cell-id="food-agua"]').click();

    // Visit Mode returned automatically to home and message bar has 'yo quiero agua'
    const messageBarBtn = page.getByRole('button', { name: 'Hablar mensaje' }).first();
    await expect(messageBarBtn).toContainText('yo');
    await expect(messageBarBtn).toContainText('quiero');
    await expect(messageBarBtn).toContainText('agua');
    await expect(page.locator('[data-cell-id="core-yo"]')).toBeVisible();

    // Enter Edit mode and customize cell 'core-mas' -> 'mucho más'
    await page.getByRole('button', { name: 'Editar' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
    await page.locator('[data-cell-id="core-mas"]').click();

    const labelInput = page.getByLabel('Etiqueta visible');
    await labelInput.fill('mucho más');
    await page.getByRole('button', { name: 'Guardar botón' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await page.getByRole('button', { name: 'Salir de edición' }).click();

    await expect(page.locator('[data-cell-id="core-mas"]')).toContainText('mucho más');

    // Reload and verify IndexedDB persistence
    await page.reload();
    await expect(page.locator('[data-cell-id="core-mas"]')).toContainText('mucho más');

    // Simulate offline mode and verify communication still works locally
    await context.setOffline(true);
    await page.locator('[data-cell-id="core-mas"]').click();
    await expect(page.getByRole('button', { name: 'Hablar mensaje' }).first()).toContainText('mucho más');
    await context.setOffline(false);
  });

  test('Optional Account + Multi-Device Sync across two clean browser contexts', async ({ browser }) => {
    const email = `sync-${Date.now()}@pictagora.org`;
    const password = 'ClaveSegura123!';

    // Device 1: edit as guest, then register to upload configuration
    const ctx1 = await browser.newContext({ viewport: { width: 1024, height: 768 } });
    const page1 = await ctx1.newPage();
    await page1.goto('/');

    await page1.getByRole('button', { name: 'Editar' }).click();
    await page1.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
    await page1.locator('[data-cell-id="core-ayuda"]').click();
    await page1.getByLabel('Etiqueta visible').fill('ayúdame');
    await page1.getByRole('button', { name: 'Guardar botón' }).click();
    await expect(page1.getByRole('dialog')).toBeHidden();
    await page1.getByRole('button', { name: 'Salir de edición' }).click();

    await page1.getByRole('button', { name: 'Cuenta' }).click();
    await page1.getByLabel('Correo electrónico').fill(email);
    await page1.getByLabel('Contraseña (mínimo 8 caracteres)').fill(password);
    await page1.getByRole('button', { name: 'Crear cuenta y guardar configuración' }).click();
    await expect(page1.getByRole('status')).toContainText('Cuenta creada');
    await ctx1.close();

    // Device 2: brand new clean browser context -> login -> verify edited board loaded
    const ctx2 = await browser.newContext({ viewport: { width: 1024, height: 768 } });
    const page2 = await ctx2.newPage();
    await page2.goto('/');
    await expect(page2.locator('[data-cell-id="core-ayuda"]')).toContainText('ayuda');

    await page2.getByRole('button', { name: 'Cuenta' }).click();
    await page2.getByRole('button', { name: 'Iniciar sesión' }).click();
    await page2.getByLabel('Correo electrónico').fill(email);
    await page2.getByLabel('Contraseña (mínimo 8 caracteres)').fill(password);
    await page2.locator('form button[type="submit"]').click();

    await expect(page2.locator('[data-cell-id="core-ayuda"]')).toContainText('ayúdame');
    await ctx2.close();
  });

  test('Accessibility: Space scanning, Escape panic stop, High Contrast CVI & ARIA labels', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/');
    await expect(page.getByRole('grid')).toBeVisible();

    // Activate scanning with Space key
    await page.keyboard.press('Space');
    await expect(page.locator('.aac-cell-scanned').first()).toBeVisible();

    // Pause with Escape
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Reanudar barrido' })).toBeVisible();

    // Toggle High Contrast CVI from More menu
    await page.getByRole('navigation').getByRole('button', { name: 'Más' }).click();
    await page.getByRole('menuitem', { name: /Alto contraste/i }).click();
    const theme = await page.evaluate(() => document.documentElement.dataset.theme);
    expect(theme).toBe('high-contrast');

    // Verify ARIA labels on key controls
    await expect(page.getByRole('button', { name: 'Hablar mensaje' }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Borrar última palabra' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Limpiar mensaje' })).toBeVisible();
  });
});
