# Pulsar

Site do **Pulsar**, otimizador de Windows gratuito para gamers.

- Site: https://rafaelmanfro2121.github.io/pulsar/
- Download direto da última versão: https://github.com/rafaelmanfro2121/pulsar/releases/latest/download/Pulsar-Setup.exe

## Como atualizar as ofertas do Mercado Livre

As ofertas aparecem no site e dentro do app (aba **Ofertas** e destaques no Painel). As duas leem o arquivo `ofertas.json`.

Para adicionar uma oferta, edite `ofertas.json` aqui no GitHub (ícone de lápis) e inclua um item na lista:

```json
{
  "atualizado": "2026-12-01",
  "ofertas": [
    {
      "titulo": "Mouse Gamer Logitech G Pro X Superlight 2",
      "categoria": "Periféricos",
      "preco": 599.90,
      "precoAntigo": 899.90,
      "parcelas": "em 10x sem juros",
      "imagem": "https://http2.mlstatic.com/D_NQ_NP_xxxxx.webp",
      "link": "https://meli.la/SEU-LINK-DE-AFILIADO",
      "destaque": true
    }
  ]
}
```

- `link`: o seu link de associado (precisa ser `mercadolivre.com.br` ou `meli.la`).
- `imagem`: clique com o botão direito na foto do anúncio > "Copiar endereço da imagem" (precisa ser do `mlstatic.com`).
- `destaque: true`: aparece primeiro e também no Painel do app.
- `principal: true`: vira o card grande de destaque da seção Promoções do site (use em só um produto).
- `upgrade: "cpu"` (ou `"gpu"`, `"ram"`, `"vram"`): o app usa esse produto como sugestão de upgrade na tela **Gargalo e upgrade** quando aquela peça for o gargalo. Sem isso, o botão abre uma busca no Mercado Livre.
- `precoAntigo` e `parcelas` são opcionais.

Depois de salvar, o site atualiza em 1 ou 2 minutos e o app mostra as ofertas novas na próxima vez que a aba for aberta.
