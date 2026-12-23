import { createClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "@/lib/supabase/env";

/**
 * Yalnızca sunucu tarafında, yetkisi doğrulanmış Admin API uçlarında kullanılır.
 * RLS'i bypass eder; istemci tarafında ASLA import edilmemelidir.
 */
export function createAdminSupabaseClient() {
  const { url, serviceRoleKey, isServiceRoleConfigured } = getSupabaseEnv();
  if (!isServiceRoleConfigured) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY yapılandırılmamış. Lütfen .env.local dosyasını kontrol edin."
    );
  }
  return createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
