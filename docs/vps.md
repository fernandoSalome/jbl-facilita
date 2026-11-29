# VPS (Hostinger)

Servidor da Hostinger (Ubuntu 24.04; o IP está no painel da Hostinger, fora do repositório, que é público), usuário **`jbl`** (sem sudo e sem acesso ao Docker). Roda o que não cabe na Vercel: o WhatsApp, o Claude Code com a assinatura e a transcrição de áudio. O detalhe da ponte está em [ferramentas/ponte-claude/LEIA-ME.md](../ferramentas/ponte-claude/LEIA-ME.md).

## O que roda lá

| Serviço | Programa | O que faz |
|---|---|---|
| Evolution API (Docker, de outra conta) | — | O WhatsApp. A instância **"Fernando"** é a do Facilita. Outras instâncias (`alisson`, `Rocha`…) são de outros sistemas: não mexer |
| `jbl-repetidor` | `~/ponte/repetidor.mjs` | Recebe o webhook da Evolution em `172.17.0.1:8110` e repassa para o Facilita e o my-leads |
| `jbl-ponte` | `~/ponte/ponte.mjs` | Três filas em paralelo, descritas abaixo |

### As filas da ponte

| Fila | A cada | Rota no Facilita | O que faz |
|---|---|---|---|
| Pedidos ao Claude | 30 s | `/api/claude/fila` | Pesquisa, Viabilidade Legal, Viabilidade Mercadológica e leitura das conversas (`classificar`), com `claude -p`. Roda vários ao mesmo tempo (desde 26/11/2026): até 3 estudos e mais 2 pedidos rápidos (pesquisa, leitura de conversas e o chat do estudo, tipo `chat`); com as vagas de estudo cheias pede `?so=rapidos`, e vice-versa. Sem pedido, pergunta de novo em 10 s. Documentos baixados pelo estudo vão por `/api/claude/documento`. No estudo, manda o `andamento.txt` para `/api/claude/andamento` a cada 30 s; se a resposta disser `parar`, mata o Claude e guarda a pasta (`parado.txt`; apagada depois de 5 dias) |
| Áudios | 30 s | `/api/claude/audio` | Baixa o áudio e transcreve com o Whisper local (`~/ponte/transcrever.py`, modelo `small`, CPU) |
| Conversas | 20 min | `/api/claude/conversas` | Lê as conversas particulares do WhatsApp (45 dias na primeira vez; depois, só o que mudou desde `~/ponte/ultima-leitura.txt`) |

Todas as rotas conferem a senha `CLAUDE_PONTE_SECRET` (`~/.ponte.env` e Vercel).

## Pastas

| Pasta | O que tem |
|---|---|
| `~/ponte/` | `ponte.mjs`, `repetidor.mjs`, `transcrever.py`, `ultima-leitura.txt` |
| `~/estudos/` | `CLAUDE.md` (instruções dos estudos), `referencia/` (padrão, regras, fontes, scripts, exemplos), `trabalho/<id>/` (cada estudo), `.venv` (Python com faster-whisper) |
| `~/pesquisas/` | Pasta de trabalho das pesquisas e dos áudios temporários |
| `~/.ponte.env`, `~/.repetidor.env` | Segredos (`chmod 600`). Nunca imprimir |

A pasta `base/` (material do professor) **não vai** para a VPS.

## Acesso (cada computador com a sua chave)

O Claude Code entra como `jbl` pelo apelido **`jbl-vps`** (`ssh jbl-vps`, `scp arquivo jbl-vps:ponte/`). A chave secreta nunca vai para o git (o repositório é público): cada computador gera a sua e a VPS aceita a pública.

Num computador novo (pedido 28/11/2026: "quando abrir o projeto no laptop ainda tenha acesso"):

1. `ssh-keygen -t ed25519 -C "facilita-<computador>"` e copie a linha de `~/.ssh/id_ed25519.pub`.
2. No painel da Hostinger → VPS → **Console web** (como root), cole, trocando `<chave pública>`:
   `su - jbl -c 'mkdir -p ~/.ssh && chmod 700 ~/.ssh && echo "<chave pública>" >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys && echo PRONTO'`
3. Em `~/.ssh/config` do computador:
   ```
   Host jbl-vps
     HostName <IP da VPS>
     User jbl
     IdentityFile ~/.ssh/id_ed25519
     IdentitiesOnly yes
     UserKnownHostsFile ~/.ssh/jbl_known_hosts
     StrictHostKeyChecking yes
   ```
4. `ssh-keyscan -t ed25519 <IP da VPS> > ~/.ssh/jbl_known_hosts` e confira com `ssh-keygen -lf ~/.ssh/jbl_known_hosts`: tem de dar **`SHA256:M1PB7Bf4okrJkdHvDFme/4zIx77X9mgSFs/zczgI4uE`** (conferido no Console web em 28/11/2026). Outro valor: não conecte e avise.

Para tirar o acesso de um computador: apague a linha dele (`facilita-<computador>`) em `/home/jbl/.ssh/authorized_keys` pelo Console web.

## Atualizar um programa

O código fonte fica no repositório em `ferramentas/ponte-claude/`. Depois de mudar:

```bash
scp ferramentas/ponte-claude/ponte.mjs jbl-vps:ponte/novo-ponte.mjs
ssh jbl-vps 'cd ~/ponte && ~/.local/node/bin/node --check novo-ponte.mjs && mv novo-ponte.mjs ponte.mjs'
ssh jbl-vps 'pkill -u jbl -f ponte/ponte.mjs'   # o systemd sobe de novo em 5 s
```

- O arquivo novo precisa terminar em `.mjs` (o `node --check` recusa outra extensão).
- O Node fica em `~/.local/node/bin/node` (não está no PATH de um `ssh` simples).
- `journalctl` não mostra nada para o usuário `jbl`. Para ver o que acontece, rode o programa na mão por alguns segundos ou grave num arquivo de registro temporário.

## Quando o WhatsApp para de chegar

Sintoma: o robô não responde e a tela de Conversas não atualiza. Conferir nesta ordem:

1. **O Facilita recebe?** `npx vercel logs requests --since 2h --query 'requestPath:/api/whatsapp/webhook'`. Normal: dezenas por hora.
2. **O repetidor recebe?** Ligar um registro temporário no `repetidor.mjs` (só o tipo do pedido, nunca o conteúdo) e olhar por 1 minuto.
3. **A Evolution recebe?** Com a chave que está no `.env` de outro sistema da VPS (sem imprimir), consultar `instance/connectionState/Fernando`, `webhook/find/Fernando` e as últimas mensagens de um grupo (`chat/findMessages/Fernando`).
4. **Sessão travada** (diz `open`, mas não guarda mensagem nova): reiniciar a instância "Fernando" (`instance/restart`) ou reconectar o aparelho pelo celular (Aparelhos conectados). **Pedir autorização ao Fernando antes**: derruba o WhatsApp por alguns segundos.
