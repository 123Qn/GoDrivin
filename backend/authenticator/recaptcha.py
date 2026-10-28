import logging
from django.conf import settings
from google.cloud import recaptchaenterprise_v1

logger = logging.getLogger(__name__)

def verify_recaptcha(token, action, platform, min_score=0.0):
    site_key = {
        "android": getattr(settings, "RECAPTCHA_ANDROID_KEY", None),
        "ios": getattr(settings, "RECAPTCHA_IOS_KEY", None),
    }.get(platform)

    if not token or not site_key:
        logger.warning("reCAPTCHA: missing token or unknown platform %r", platform)
        return False
    try:
        client = recaptchaenterprise_v1.RecaptchaEnterpriseServiceClient()
        event = recaptchaenterprise_v1.Event(site_key=site_key, token=token)
        request = recaptchaenterprise_v1.CreateAssessmentRequest(
            parent=f"projects/{settings.GCP_PROJECT_ID}",
            assessment=recaptchaenterprise_v1.Assessment(event=event),
        )
        response = client.create_assessment(request)
    except Exception as e:
        logger.warning("reCAPTCHA Enterprise error: %s", e)
        return False

    logger.warning(
        "reCAPTCHA assessment: valid=%s action=%s score=%s reasons=%s",
        response.token_properties.valid,
        response.token_properties.action,
        response.risk_analysis.score,
        response.token_properties.invalid_reason,
    )

    return (
        response.token_properties.valid
        and response.token_properties.action == action
        and response.risk_analysis.score >= min_score
    )