export interface ReportBranding {
  agencyName: string | null;
  agencyLogoUrl: string | null;
  agencyWebsite: string | null;
  hideOpenCiteBranding: boolean;
}

function clean(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function isTruthy(value: string | undefined): boolean {
  return ['1', 'true', 'yes', 'on'].includes((value ?? '').trim().toLowerCase());
}

/**
 * White-label settings for public client reports. Read from runtime env on the
 * server so self-hosters can re-brand reports without rebuilding the image.
 */
export function getReportBranding(env: NodeJS.ProcessEnv = process.env): ReportBranding {
  return {
    agencyName: clean(env.NEXT_PUBLIC_AGENCY_NAME),
    agencyLogoUrl: clean(env.NEXT_PUBLIC_AGENCY_LOGO_URL),
    agencyWebsite: clean(env.NEXT_PUBLIC_AGENCY_WEBSITE),
    hideOpenCiteBranding: isTruthy(env.NEXT_PUBLIC_HIDE_OPENCITE_BRANDING),
  };
}
