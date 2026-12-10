// Public production host, verified anonymously. Never use a WebView/dev origin.
export const publicBookingOrigin='https://date-loom-kmokaya864-5310.vercel.app';
export function guestBookingLink(slug){
 if(typeof slug!=='string'||!slug.trim())throw new Error('A booking page slug is required');
 return `${publicBookingOrigin}/?book=${encodeURIComponent(slug)}`;
}
