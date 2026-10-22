import { Recaptcha, RecaptchaAction } from '@google-cloud/recaptcha-enterprise-react-native';

const ANDROID_SITE_KEY = process.env.EXPO_PUBLIC_RECAPTCHA_ANDROID_SITE_KEY;
const IOS_SITE_KEY = process.env.EXPO_PUBLIC_RECAPTCHA_IOS_SITE_KEY;

type MobilePlatform = 'android' | 'ios';

const clientPromises: Partial<
  Record<MobilePlatform, ReturnType<typeof Recaptcha.fetchClient>>
> = {};

export async function getCaptchaToken(platform: MobilePlatform) {
  const siteKey = platform === 'android' ? ANDROID_SITE_KEY : IOS_SITE_KEY;
  if (!siteKey) {
    throw new Error(`Missing ${platform} reCAPTCHA Enterprise site key`);
  }

  if (!clientPromises[platform]) {
    clientPromises[platform] = Recaptcha.fetchClient(siteKey);
  }
  const client = await clientPromises[platform]!;
  return client.execute(RecaptchaAction.LOGIN());
}