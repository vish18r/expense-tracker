/** Apps whose notifications the listener understands. 'collection' apps feed the shop's Daily collection, never personal money. */
export type CaptureApp = { package: string; label: string; role: 'personal' | 'collection' };

export const PAYTM_BUSINESS_PACKAGE = 'com.paytm.business';

export const CAPTURE_APPS: CaptureApp[] = [
  { package: 'com.phonepe.app', label: 'PhonePe', role: 'personal' },
  { package: 'com.google.android.apps.nbu.paisa.user', label: 'Google Pay', role: 'personal' },
  { package: 'net.one97.paytm', label: 'Paytm', role: 'personal' },
  { package: 'in.org.npci.upiapp', label: 'BHIM', role: 'personal' },
  { package: 'com.dreamplug.androidapp', label: 'CRED', role: 'personal' },
  { package: 'com.snapwork.hdfc', label: 'HDFC Bank', role: 'personal' },
  { package: 'com.csam.icici.bank.imobile', label: 'ICICI iMobile', role: 'personal' },
  { package: 'com.sbi.lotusintouch', label: 'SBI YONO', role: 'personal' },
  { package: 'com.axis.mobile', label: 'Axis Mobile', role: 'personal' },
  { package: 'com.mobikwik_new', label: 'MobiKwik', role: 'personal' },
  { package: PAYTM_BUSINESS_PACKAGE, label: 'Paytm for Business', role: 'collection' },
];

export const PERSONAL_APP_PACKAGES: string[] = CAPTURE_APPS.filter((a) => a.role === 'personal').map((a) => a.package);

export function isCollectionApp(pkg: string): boolean {
  return CAPTURE_APPS.some((a) => a.package === pkg && a.role === 'collection');
}
