/**
 * An SVG as an address. Quotes are escaped too: the exporter looks for `url()`
 * inside the CSS, and an unescaped quote lets it mistake the references of the
 * picture itself, like `url(#g)`, for files it should go and fetch.
 */
export const svgDataUrl = (markup: string) => `data:image/svg+xml,${encodeURIComponent(markup).replace(/'/g, '%27')}`
