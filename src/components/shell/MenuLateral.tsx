"use client";

import { useState } from "react";

export const COOKIE_MENU = "menu";

/**
 * Menu lateral que recolhe (pedido 28/11/2026): o botão na borda fecha o menu e deixa só os ícones; clicou de novo,
 * expande. A escolha fica num cookie para a próxima página já abrir igual, sem piscar.
 */
export default function MenuLateral({ recolhidoInicial, children }: { recolhidoInicial: boolean; children: React.ReactNode }) {
  const [recolhido, setRecolhido] = useState(recolhidoInicial);

  function trocar() {
    const novo = !recolhido;
    setRecolhido(novo);
    document.cookie = `${COOKIE_MENU}=${novo ? "recolhido" : "aberto"}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <aside data-recolhido={recolhido} className="menu-lateral sticky top-0 z-30 flex h-screen shrink-0 flex-col bg-navy text-white print:hidden">
      <button
        onClick={trocar}
        title={recolhido ? "Abrir o menu" : "Recolher o menu"}
        aria-label={recolhido ? "Abrir o menu" : "Recolher o menu"}
        className="absolute -right-3 top-7 z-10 grid h-6 w-6 place-items-center rounded-full border border-gold/60 bg-navy text-[13px] leading-none text-gold shadow-md hover:bg-gold hover:text-navy"
      >
        {recolhido ? "›" : "‹"}
      </button>
      {children}
    </aside>
  );
}
