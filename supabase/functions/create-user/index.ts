// Creates an auth user. Only admins may call it.
// Runs on the server because it needs the secret key, which must never ship in the app.
import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type'
}

// Errors carry a `code` so the app can show a translated message.
function fail(code: string, message: string, status = 400): Response {
  return json({ code, error: message }, status)
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
  })
}

function secretKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (legacy) return legacy
  const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}')
  return keys.default
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return fail('methodNotAllowed', 'Method not allowed', 405)

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, secretKey(), {
    auth: { persistSession: false }
  })

  // 1. Who is calling? Verify their access token.
  const token = req.headers.get('Authorization')?.replace('Bearer ', '') ?? ''
  const { data: auth } = await admin.auth.getUser(token)
  if (!auth.user) return fail('notSignedIn', 'You must be signed in.', 401)

  // 2. Are they an admin?
  const { data: caller } = await admin.from('profiles').select('role').eq('id', auth.user.id).single()
  if (caller?.role !== 'admin') return fail('forbidden', 'Only admins can create users.', 403)

  // 3. Validate input.
  const { email, password, fullName, role } = await req.json().catch(() => ({}))
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return fail('invalidEmail', 'A valid email is required.')
  }
  if (typeof password !== 'string' || password.length < 8) {
    return fail('passwordTooShort', 'Password must have at least 8 characters.')
  }
  if (typeof fullName !== 'string' || !fullName.trim()) {
    return fail('nameRequired', 'Full name is required.')
  }
  if (role !== 'admin' && role !== 'user') {
    return fail('invalidRole', 'Role must be admin or user.')
  }

  // 4. Create the user. The profile row is created by the on_auth_user_created trigger.
  const { error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName.trim() },
    app_metadata: { role }
  })
  if (error) {
    if (error.message.toLowerCase().includes('already')) {
      return fail('emailExists', 'A user with that email already exists.')
    }
    return fail('unknown', error.message)
  }

  return json({ ok: true })
})
