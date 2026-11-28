-- Pedido 28/11/2026: o estudo de Valinhos "ficou impecável" e vira a base dos próximos; a área marcada vai junto
-- como modelo em todo estudo novo da VPS
ALTER TABLE "Area" ADD COLUMN "modeloEstudo" BOOLEAN NOT NULL DEFAULT false;
