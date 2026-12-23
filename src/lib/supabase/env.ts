export function getSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";

  return {
    url,
    anonKey,
    serviceRoleKey,
    isConfigured: Boolean(
      url &&
        anonKey &&
        !url.includes("your-project-ref") &&
        !anonKey.includes("your-supabase-anon-key")
    ),
    isServiceRoleConfigured: Boolean(
      url &&
        serviceRoleKey &&
        !serviceRoleKey.includes("your-supabase-service-role-key")
    ),
  };
}
