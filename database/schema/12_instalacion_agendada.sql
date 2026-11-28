-- 12 · Instalaciones agendadas (se ejecuta después del 11).
-- Una instalación nueva con fecha de hoy o futura se agenda como una visita de tipo "instalacion":
-- aparece en el calendario y en el panel del técnico como cualquier mantención. Con fecha pasada
-- solo se registra (ya está hecha). Estas visitas no tienen suscripción: no cuentan en el plan.
--
-- La instalación queda "por instalar" (instalada = false) hasta que:
--   · el técnico (o ENINTI) envía el informe de la visita de instalación, o
--   · ENINTI confirma en la ficha que ya está instalada.
-- Si la visita se cancela, la instalación sigue por instalar: ENINTI la reagenda o la confirma.
-- Mientras no esté instalada, el cliente no puede contratar un plan para ella.
alter type public.tipo_mantencion add value if not exists 'instalacion';

alter table public.instalaciones add column if not exists instalada boolean not null default true;
comment on column public.instalaciones.instalada is
  'false mientras la instalación está agendada o por reagendar; pasa a true con el informe de su visita de instalación o cuando ENINTI la confirma';
