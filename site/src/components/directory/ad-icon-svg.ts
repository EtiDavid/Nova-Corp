/** Small ADUC-style object icons as SVG strings (shared by AdIcon.astro and the profile logo). Decorative only. */
import type { AdType } from "./types";
const paths: Record<AdType, string> = {
  ou: '<path d="M2 6a1 1 0 0 1 1-1h6l2 2h10a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z" fill="#f1c21b" stroke="#8e6a00" stroke-width="1"/><rect x="14" y="12" width="7" height="6" rx="1" fill="#fff" stroke="#0f62fe" stroke-width="1.2"/><path d="M15.5 15h4" stroke="#0f62fe" stroke-width="1.2"/>',
  container: '<path d="M2 6a1 1 0 0 1 1-1h6l2 2h10a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z" fill="#f1c21b" stroke="#8e6a00" stroke-width="1"/>',
  user: '<circle cx="12" cy="8" r="4" fill="#78a9ff" stroke="#0043ce"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7z" fill="#78a9ff" stroke="#0043ce"/>',
  group: '<circle cx="8.5" cy="8.5" r="3.2" fill="#a6c8ff" stroke="#0043ce"/><circle cx="15.5" cy="8.5" r="3.2" fill="#78a9ff" stroke="#0043ce"/><path d="M2 20c0-3.6 2.9-5.6 6.5-5.6S15 16.4 15 20zM9 20c0-3.6 2.9-5.6 6.5-5.6S22 16.4 22 20z" fill="#78a9ff" stroke="#0043ce"/>',
  computer: '<rect x="3" y="4" width="18" height="12" rx="1" fill="#e0e0e0" stroke="#393939"/><rect x="5" y="6" width="14" height="8" fill="#78a9ff"/><path d="M9 20h6M12 16v4" stroke="#393939" stroke-width="1.6"/>',
  "domain-controller": '<rect x="5" y="2" width="14" height="20" rx="1" fill="#e0e0e0" stroke="#393939"/><path d="M8 6h8M8 10h8M8 14h8" stroke="#393939" stroke-width="1.4"/><circle cx="16" cy="18.5" r="1.4" fill="#24a148"/>',
  gpo: '<rect x="4" y="3" width="16" height="18" rx="1" fill="#fff" stroke="#393939"/><path d="M7 8h10M7 12h10M7 16h6" stroke="#0f62fe" stroke-width="1.4"/>',
};
export const adIconSvg = (type: AdType, size = 22) =>
  `<svg class="ad-icon ad-icon-${type}" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false">${paths[type]}</svg>`;
