'use server';

import { createServerActionClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import { generateObject } from 'ai';
import { openai } from '@ai-sdk/openai';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';

interface GenerateWebsiteParams {
  lead_id: string;
  business_name: string;
  category: string;
  user_id: string;
}

interface GenerateWebsiteResult {
  success: boolean;
  subdomain_slug?: string;
  error?: string;
}

const ServiceSchema = z.object({
  title: z.string(),
  description: z.string(),
});

const PageConfigSchema = z.object({
  primaryColor: z.string().describe('A single Tailwind CSS color name (e.g. "blue", "emerald", "rose").'),
  heroTitle: z.string(),
  heroSubtitle: z.string(),
  aboutText: z.string(),
  services: z.array(ServiceSchema).length(3),
  ctaText: z.string(),
});

type PageConfig = z.infer<typeof PageConfigSchema>;

function slugify(businessName: string): string {
  return businessName
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function withRandomSuffix(slug: string): string {
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${slug}-${suffix}`;
}

export async function generateWebsite({
  lead_id,
  business_name,
  category,
  user_id,
}: GenerateWebsiteParams): Promise<GenerateWebsiteResult> {
  if (!lead_id || !business_name?.trim() || !user_id) {
    return { success: false, error: 'Missing required configuration elements.' };
  }

  const supabase = createServerActionClient({ cookies });

  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !authUser || authUser.id !== user_id) {
    return { success: false, error: 'Unauthorized credential block.' };
  }

  let pageConfig: PageConfig;
  try {
    const { object } = await generateObject({
      model: openai('gpt-4o-mini'),
      schema: PageConfigSchema,
      prompt: `Write compelling marketing copy for a one-page local business website. Name: ${business_name}, Category: ${category || 'Service'}. Return exactly 3 premium services layouts.`,
    });
    pageConfig = object;
  } catch (err) {
    return { success: false, error: 'Failed to construct site components through OpenAI models.' };
  }

  const baseSlug = slugify(business_name) || 'preview-site';
  let insertedSlug: string | null = null;
  const MAX_SLUG_RETRIES = 3;

  for (let attempt = 0; attempt < MAX_SLUG_RETRIES; attempt++) {
    const candidateSlug = attempt === 0 ? baseSlug : withRandomSuffix(baseSlug);

    const { data: inserted, error: insertError } = await supabase
      .from('websites')
      .insert({
        lead_id,
        user_id,
        business_name,
        subdomain_slug: candidateSlug,
        page_config: pageConfig,
        published_status: false,
      })
      .select('subdomain_slug')
      .single();

    if (!insertError && inserted) {
      insertedSlug = inserted.subdomain_slug;
      break;
    }

    if (insertError?.code === '23505') {
      continue;
    }

    if (insertError) {
      const isCreditError = insertError.message?.toLowerCase().includes('insufficient credits');
      return {
        success: false,
        error: isCreditError
          ? 'Insufficient balance: Generating a site requires exactly 5 credits.'
          : `Database structural failure: ${insertError.message}`,
      };
    }
  }

  if (!insertedSlug) {
    return { success: false, error: 'Failed to write a unique subdomain slug layer.' };
  }

  revalidatePath('/dashboard');
  return { success: true, subdomain_slug: insertedSlug };
}
