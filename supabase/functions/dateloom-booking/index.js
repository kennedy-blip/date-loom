// Server runtime entry; no service credentials are ever bundled into web assets.
import {createBookingHTTPHandler,createSupabaseBookingTransport} from '../../../src/lib/api/bookingHTTP.js';
const required=name=>{const value=Deno.env.get(name);if(!value)throw new Error(`Missing server configuration: ${name}`);return value;};
const transport=createSupabaseBookingTransport({url:required('SUPABASE_URL'),serviceKey:required('SUPABASE_SERVICE_ROLE_KEY'),publicKey:required('SUPABASE_ANON_KEY')});
Deno.serve(createBookingHTTPHandler(transport));
