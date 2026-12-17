-- O módulo call center saiu do código (dez 2026). As tabelas dele (CompanyData*, CompanyLead*) ficam até à versão
-- seguinte, para o código antigo aguentar uma atualização que volte atrás; aqui só se desliga o módulo e se tiram
-- as permissões e os avisos que já não existem.
UPDATE "Module" SET "isActive" = false WHERE "name" = 'call_center';
UPDATE "CompanyModule" SET "isActive" = false
 WHERE "moduleId" IN (SELECT "id" FROM "Module" WHERE "name" = 'call_center');

UPDATE "CompanyRole"
   SET "permissions" = ARRAY(SELECT p FROM unnest("permissions") AS p WHERE p NOT LIKE 'data.%' AND p NOT LIKE 'leads.%')
 WHERE EXISTS (SELECT 1 FROM unnest("permissions") AS p WHERE p LIKE 'data.%' OR p LIKE 'leads.%');
UPDATE "CompanyMember"
   SET "extraPermissions" = ARRAY(SELECT p FROM unnest("extraPermissions") AS p WHERE p NOT LIKE 'data.%' AND p NOT LIKE 'leads.%'),
       "deniedPermissions" = ARRAY(SELECT p FROM unnest("deniedPermissions") AS p WHERE p NOT LIKE 'data.%' AND p NOT LIKE 'leads.%')
 WHERE EXISTS (SELECT 1 FROM unnest("extraPermissions" || "deniedPermissions") AS p WHERE p LIKE 'data.%' OR p LIKE 'leads.%');

DELETE FROM "Notification" WHERE "kind" = 'lead_callback_due';
