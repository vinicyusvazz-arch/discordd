# ODS Call Ultra — 100% estático

Sem Firebase, sem Node.js e sem `server.js`.

A aplicação roda no GitHub Pages e usa:
- WebRTC para mídia P2P;
- PeerJS Cloud somente para sinalização/descoberta dos peers;
- DataChannels para chat, presença e controles;
- `getDisplayMedia()` para compartilhamento de tela.

## Como usar

1. Suba `index.html`, `app.js` e `style.css` para um repositório.
2. Ative GitHub Pages.
3. Abra o site em HTTPS.
4. O primeiro usuário cria uma sala.
5. Clique em **Convidar** e mande o link.
6. Os demais abrem o link e entram na mesma call.

O link contém o ID do host da sala. O host não precisa configurar Firebase.

## Limitações honestas

Sem um backend de aplicação não há contas, banco, histórico permanente ou lista global de amigos.

PeerJS fornece a sinalização; depois, áudio/vídeo/dados usam WebRTC. PeerJS documenta que, na prática, conexões P2P em grupo ficam limitadas pela capacidade dos navegadores e recomenda SFU para grupos maiores. TURN também pode ser necessário em algumas redes. Veja a documentação oficial: https://peerjs.com/client/faq

Para 3–8 amigos, esta arquitetura é adequada como projeto pessoal. Para dezenas de usuários por call, o próximo salto é um SFU.
