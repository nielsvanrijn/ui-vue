// A simplified Australian flag for the demo (blue field, Union Jack canton, Commonwealth and Southern Cross stars)
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
<rect width="32" height="32" fill="#012169"/>
<path d="M0 0L16 16M16 0L0 16" stroke="#fff" stroke-width="3.2"/>
<path d="M0 0L16 16M16 0L0 16" stroke="#C8102E" stroke-width="1.1"/>
<path d="M8 0V16M0 8H16" stroke="#fff" stroke-width="5"/>
<path d="M8 0V16M0 8H16" stroke="#C8102E" stroke-width="3"/>
<g fill="#fff"><circle cx="8" cy="24.5" r="2.6"/><circle cx="24" cy="8" r="1.2"/><circle cx="20" cy="15" r="1.2"/><circle cx="28" cy="14" r="1.2"/><circle cx="24" cy="26" r="1.4"/><circle cx="26.5" cy="19" r="0.7"/></g>
</svg>`

export default `data:image/svg+xml,${encodeURIComponent(svg)}`
