-- As apps ligadas passam a ter permissões próprias (apps.view, apps.connect, apps.use) em vez das das definições.
-- Quem as tinha não perde nada: settings.view dá apps.view; settings.edit dá apps.view, apps.connect e apps.use.
-- O mesmo nas dadas a mais a um membro. Nas tiradas: sem settings.view sai apps.view; sem settings.edit saem
-- apps.connect e apps.use.
UPDATE "CompanyRole"
   SET "permissions" = ARRAY(
         SELECT DISTINCT p FROM unnest(
           "permissions"
           || ARRAY['apps.view']
           || CASE WHEN 'settings.edit' = ANY("permissions") THEN ARRAY['apps.connect', 'apps.use'] ELSE ARRAY[]::text[] END
         ) AS p ORDER BY p)
 WHERE "permissions" && ARRAY['settings.view', 'settings.edit'];

UPDATE "CompanyMember"
   SET "extraPermissions" = ARRAY(
         SELECT DISTINCT p FROM unnest(
           "extraPermissions"
           || ARRAY['apps.view']
           || CASE WHEN 'settings.edit' = ANY("extraPermissions") THEN ARRAY['apps.connect', 'apps.use'] ELSE ARRAY[]::text[] END
         ) AS p ORDER BY p)
 WHERE "extraPermissions" && ARRAY['settings.view', 'settings.edit'];

UPDATE "CompanyMember"
   SET "deniedPermissions" = ARRAY(
         SELECT DISTINCT p FROM unnest(
           "deniedPermissions"
           || CASE WHEN 'settings.view' = ANY("deniedPermissions") THEN ARRAY['apps.view'] ELSE ARRAY[]::text[] END
           || CASE WHEN 'settings.edit' = ANY("deniedPermissions") THEN ARRAY['apps.connect', 'apps.use'] ELSE ARRAY[]::text[] END
         ) AS p ORDER BY p)
 WHERE "deniedPermissions" && ARRAY['settings.view', 'settings.edit'];
