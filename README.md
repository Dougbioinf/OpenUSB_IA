
<p align="center">
  <img src="docs/media_1797096717242_04124095.png" alt="Texto alternativo" width="200">
</p>

# OpenUSB_IA
OpenUSB IA, um assistente de inteligência artificial portátil, privado e 100% local executado diretamente de um pendrive USB. 

Principais funcionalidades:

- O chat funciona offline: utiliza IA local, sem internet.
- Anexos de texto: TXT, MD, CSV, JSON e código.
- Comandos de voz: permite falar e ouvir respostas.
- Modelos substituíveis: permite trocar o modelo de IA.
- Pesquisa na Web: busca informações na internet.
- Fontes consultadas: apresenta as fontes das pesquisas.

## Tecnologias

| Parte | Tecnologia |
|---|---|
| Interface | React 19, TypeScript, Vite, Tailwind CSS 4 |
| Desenvolvimento | Node.js, Express (`server.ts`) |
| Launcher (`OpenUSB IA.exe`) | Go |
| Motor de IA | llamafile 0.10.7 (llama.cpp) |
| Modelo padrão | Gemma-4-E2B Uncensored, GGUF Q4_K_P (~2,5 GB) |

## Arquitetura do pendrive
```text
OpenUSB-IA/
├── OpenUSB IA.exe       # launcher em Go; abre a interface no Chrome
├── runtime/             # llamafile.exe
├── models/              # modelos *.gguf
├── interface/dist/      # interface web compilada
├── config/openusb.json  # modelo, parâmetros e portas
├── dados/               # histórico de conversas (conversas.json)
└── docs/                # manual e licenças
```

## O modelo de IA substituível 
```text
A pasta models pode estar em modo aculto
Na pasta models ele enconta "nome do modelo .gguf"  se estiver em outro formato ele não acha! 
```
## Como instalar

Requisitos: Windows 10/11 de 64 bits, Node.js 20+, Go 1.22+, Google Chrome e internet na instalação.

1. Clique em **Code > Download ZIP** e extraia.
2. Abra o PowerShell na pasta extraída e rode (troque `E:\` pela letra do pendrive):

```powershell
powershell -ExecutionPolicy Bypass -File packaging\build-usb-package.ps1 -OutputDrive "E:\"
```

3. No pendrive, abra `OpenUSB-IA\OpenUSB IA.exe`.
