import type { SymbolRef } from '../../core/model/types';
import { getLocalSymbol } from '../../core/symbols/catalog';
import { customAssetsSignal } from '../../state/appStore';

interface SymbolViewProps {
  symbol?: SymbolRef;
  className?: string;
}

export function SymbolView({ symbol, className = 'w-10 h-10' }: SymbolViewProps) {
  if (!symbol) return null;

  if (symbol.provider === 'local') {
    const entry = getLocalSymbol(symbol.id);
    if (!entry) return null;
    return (
      <svg
        viewBox="0 0 64 64"
        class={className}
        aria-hidden="true"
        // Safe static trusted SVG markup from built-in catalog
        dangerouslySetInnerHTML={{ __html: entry.svgPath }}
      />
    );
  }

  if (symbol.provider === 'emoji') {
    return (
      <span class={`inline-flex items-center justify-center text-3xl leading-none ${className}`} aria-hidden="true">
        {symbol.id}
      </span>
    );
  }

  const src =
    symbol.provider === 'custom'
      ? customAssetsSignal.value[symbol.id] ?? symbol.url
      : symbol.url;

  if (!src) return null;

  return (
    <img
      src={src}
      alt={symbol.alt ?? ''}
      loading="lazy"
      decoding="async"
      class={`${className} object-contain rounded`}
    />
  );
}
