import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export type PermissionAction =
  | "view"
  | "create"
  | "edit"
  | "validate"
  | "delete"
  | "export"
  | "administer"
  | "manage";

/**
 * Permissions effectives de l'utilisateur connecté (via ses rôles).
 * La base applique la règle de son côté : ceci ne sert qu'à adapter l'interface.
 */
export const usePermissions = () => {
  const { user } = useAuth();

  const query = useQuery({
    queryKey: ["my-permissions", user?.id],
    queryFn: async () => {
      if (!user) return new Set<string>();
      const { data, error } = await supabase.rpc("get_user_permissions", {
        _user_id: user.id,
      });
      if (error) throw error;
      return new Set(((data || []) as { code: string }[]).map((r) => r.code));
    },
    enabled: !!user?.id,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
    refetchOnWindowFocus: true,
  });

  // Garde-fou : un cache restauré pourrait rendre autre chose qu'un Set.
  const raw = query.data as unknown;
  const codes: Set<string> =
    user && raw instanceof Set ? (raw as Set<string>) : new Set(user && Array.isArray(raw) ? (raw as string[]) : []);

  /** `can("clients", "create")` ou `can("clients.create")` */
  const can = (module: string, action?: PermissionAction) =>
    codes.has(action ? `${module}.${action}` : module);

  return {
    permissions: codes,
    can,
    isLoading: query.isLoading,
    refetch: query.refetch,
  };
};
