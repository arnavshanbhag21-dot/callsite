'use server';

import { createServerActionClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';

type SubscriptionTier = 'starter' | 'pro' | 'business';

interface ScrapeParams {
  keyword: string;
  location: string;
  user_id: string;
}

interface ScrapedLead {
  business_name: string;
  address: string | null;
  phone: string | null;
  category: string | null;
  google_place_id: string;
}

interface ScrapeResult {
  success: boolean;
  data?: ScrapedLead[];
  error?: string;
}

interface GooglePlace {
  id: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  primaryType?: string;
  websiteUri?: string;
}

interface GooglePlacesSearchTextResponse {
  places?: GooglePlace[];
}

const SEARCH_LIMITS: Record<SubscriptionTier, number> = {
  starter: 5,
  pro: 25,
  business: 100,
};

const MAX_LEADS_RETURNED = 50;

export async function scrapeLeads({
  keyword,
  location,
  user_id,
}: ScrapeParams): Promise<ScrapeResult> {
  if (!keyword?.trim() || !location?.trim()) {
    return { success: false, error: 'Keyword and location are required.' };
  }
  if (!user_id) {
    return { success: false, error: 'Missing user_id.' };
  }

  // Safe multi-tenant server initialization matching cookie context
  const supabase = createServerActionClient({ cookies });

  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !authUser || authUser.id !== user_id) {
    return { success: false, error: 'Unauthorized profile execution.' };
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('subscription_tier, search_count_this_month')
    .eq('id', user_id)
    .single();

  if (profileError || !profile) {
    return { success: false, error: 'Could not load subscriber profile configuration.' };
  }

  const tier = profile.subscription_tier as SubscriptionTier;
  const limit = SEARCH_LIMITS[tier];

  if (limit === undefined) {
    return { success: false, error: `Unrecognized subscription tier balance: ${tier}` };
  }

  if (profile.search_count_this_month >= limit) {
    return {
      success: false,
      error: `Monthly search limit reached (${limit} searches for the ${tier} plan). Upgrade your plan balance to continue.`,
    };
  }

  const { error: incrementError } = await supabase
    .from('profiles')
    .update({ search_count_this_month: profile.search_count_this_month + 1 })
    .eq('id', user_id);

  if (incrementError) {
    return { success: false, error: 'Failed to balance search allotments.' };
  }

  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey) {
    return { success: false, error: 'Server configuration mismatch: missing Places key link.' };
  }

  const textQuery = `${keyword.trim()} in ${location.trim()}`;

  let placesResponse: Response;
  try {
    placesResponse = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': [
          'places.id',
          'places.displayName',
          'places.formattedAddress',
          'places.nationalPhoneNumber',
          'places.internationalPhoneNumber',
          'places.primaryType',
          'places.websiteUri',
        ].join(','),
      },
      body: JSON.stringify({ textQuery }),
    });
  } catch {
    return { success: false, error: 'Network communication failure with Google Endpoints.' };
  }

  if (!placesResponse.ok) {
    return { success: false, error: 'Google Places execution error recorded.' };
  }

  const placesData = (await placesResponse.json()) as GooglePlacesSearchTextResponse;
  const places = placesData.places ?? [];

  const noWebsitePlaces = places.filter(
    (place) => place.websiteUri === null || place.websiteUri === undefined
  );

  const leadsToInsert = noWebsitePlaces
    .slice(0, MAX_LEADS_RETURNED)
    .map((place) => ({
      business_name: place.displayName?.text ?? 'Unknown Business',
      address: place.formattedAddress ?? null,
      phone: place.nationalPhoneNumber ?? place.internationalPhoneNumber ?? null,
      category: place.primaryType ?? null,
      google_place_id: place.id,
      user_id,
    }));

  if (leadsToInsert.length === 0) {
    return { success: true, data: [] };
  }

  const { data: insertedLeads, error: insertError } = await supabase
    .from('leads')
    .upsert(leadsToInsert, {
      onConflict: 'google_place_id',
      ignoreDuplicates: true,
    })
    .select('business_name, address, phone, category, google_place_id');

  if (insertError) {
    return { success: false, error: `Database write operation rejected: ${insertError.message}` };
  }

  revalidatePath('/dashboard');
  return { success: true, data: insertedLeads as ScrapedLead[] };
}
