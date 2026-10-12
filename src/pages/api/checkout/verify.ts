import type { APIRoute } from 'astro';
import { forwardToFunction } from '@/lib/checkout/functions';

export const prerender = false;
export const POST: APIRoute = (context) => forwardToFunction(context, 'verify-payment');
