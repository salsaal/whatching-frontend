// Which window Meta shows when connecting a number: the number already on
// the WhatsApp Business app, or a new number. Embedded Signup v4 turns the
// app option on with featureType; v5 has it on by default and turns it off
// with `features`. (Meta moved v2 and v3 sessions to v4 on 15 Oct 2026.)

export const BUSINESS_APP_FEATURE = "whatsapp_business_app_onboarding";

export const signupFeatureExtras = (
  version: string,
  withBusinessApp: boolean
): Record<string, unknown> => {
  if (/^v5/i.test(version)) {
    return withBusinessApp
      ? {}
      : { features: [{ name: BUSINESS_APP_FEATURE, enabled: false }] };
  }
  return withBusinessApp
    ? { featureType: BUSINESS_APP_FEATURE, feature_type: BUSINESS_APP_FEATURE }
    : {};
};
