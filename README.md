
<p align="center">
  <img src="docs/media_1797096717242_04124095.png" alt="Texto alternativo" width="200">
</p>

# OpenUSB_IA
OpenUSB IA, um assistente de inteligência artificial portátil, privado e 100% local executado diretamente de um pendrive USB. 

Principais funcionalidades:

- Funcionamento offline: utiliza IA local, sem internet.
- Leitura de documentos: carrega PDFs e outros formatos.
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
