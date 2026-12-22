// Keep compact display names and optimized local photography paired with the exact catalogue item.
export const featuredProducts: Record<string, [string, string, string]> = {
  'lenovo-ideapad-slim-3-15irh10-512gb-ssd': ['ideapad-slim', 'Lenovo IdeaPad Slim 3', 'Core i7 · 512GB SSD'],
  'hp-laserjet-m111a-7md67a-b19': ['m111a', 'HP LaserJet M111a', 'Monochrome laser printer'],
  'hp-victus-15-fa2787nr-core-i7-13th-gen-16gb-512gb-ssd-rtx-5060-8gb': ['victus', 'HP Victus 15', 'Core i7 · 16GB RAM · 512GB SSD'],
  'hp-prodesk-600-g9-i5-tower-12th-gen-1tb-hdd': ['prodesk-600', 'HP ProDesk 600 G9', 'Core i5 · 8GB RAM · 1TB HDD'],
  'toshiba-dynabook-k50-64gb-storage': ['dynabook', 'Toshiba Dynabook K50', 'Celeron · 4GB RAM · 64GB'],
  'hp-laserjet-mfp-m141a-150a-7md73a': ['m141a', 'HP LaserJet M141a', 'Print, copy and scan'],
  'lenovo-loq-15-gaming-ai-i7-13650hx-16gb-512gb-ssd-rtx-5050-8gb-15-6-fhd-144hz': ['loq', 'Lenovo LOQ 15', 'Core i7 · 16GB RAM · 512GB SSD'],
  'hp-elitedesk-800-g6-i7-mini-desktop-10th-gen-256gb-ssd': ['elitedesk', 'HP EliteDesk 800 G6', 'Core i7 · 8GB RAM · 256GB SSD'],
  'lenovo-ideapad-3-64gb-storage': ['ideapad', 'Lenovo IdeaPad 3', 'Celeron · 4GB RAM · 64GB'],
  'hp-officejet-pro-9720-wide-format-all-in-one-53n94c-614': ['officejet', 'HP OfficeJet Pro 9720', 'Wide-format all-in-one printer'],
  'lenovo-legion-5-16iax10-core-ultra-9-32gb-1tb-ssd-rtx-5060-8gb': ['legion', 'Lenovo Legion 5', 'Core Ultra 9 · 32GB RAM · 1TB SSD'],
  'hp-prodesk-400-g6-i3-sff-9th-gen-500gb-hdd': ['prodesk-400', 'HP ProDesk 400 G6', 'Core i3 · 8GB RAM · 500GB HDD']
};

export const collectionProducts: typeof featuredProducts = {
  ...featuredProducts,
  'hp-probook-430-g7-generation-500gb-hdd': ['probook-430', 'HP ProBook 430 G7', 'Core i5 · 8GB RAM · 500GB HDD'],
  'dell-7480-core-i5-7th-gen-8gb-256gb-ssd': ['dell-7480', 'Dell Latitude 7480', 'Core i5 · 8GB RAM · 256GB SSD'],
  'dell-7480-core-i7-6th-gen-8gb-256gb-ssd': ['dell-7480', 'Dell Latitude 7480', 'Core i7 · 8GB RAM · 256GB SSD']
};
