# Alô Cidade v1 — configuração e validação

Aplicação web estática PWA, Firebase Auth (Google), Firestore e Leaflet/OpenStreetMap. Não há servidor, funções pagas, Analytics ou Firebase Storage nesta versão.

## Publicar no GitHub Pages

1. No repositório, abra **Settings > Pages**.
2. Em Build and deployment, escolha **Deploy from a branch**, branch **main** e pasta **/ (root)**, depois **Save**.
3. Aguarde o deploy e abra https://bqbdev.github.io/alo-cidade/. O link só ficará operacional depois do deploy.
4. No Firebase Authentication > Settings > Authorized domains, adicione `bqbdev.github.io` (sem caminho ou protocolo).
5. No Firestore > Rules, copie integralmente o arquivo `firestore.rules`, revise no simulador e publique. Não use regras de teste.
6. Para reduzir trabalho e tamanho dos índices, em Firestore > Indexes > Single field, desative a indexação de `photo` nos grupos `submissions` e `reports`. Opcional para o piloto, mas recomendado.

## Administrador inicial

1. Abra a plataforma publicada, clique em Entrar e autentique-se com a conta Google administrativa.
2. No Perfil, copie seu UID.
3. No console Firebase, Firestore > Data, crie coleção `admins`, documento com esse UID exato e campo booleano `enabled: true`.
   O acesso é concedido quando o documento existe e enabled é true; remova-o ou altere esse valor para false se quiser revogar a função.
   Nenhum cliente pode criar documentos de administradores pelas regras.
4. Saia, entre novamente e acesse Perfil > Painel de moderação.

## Fluxo de validação antes de lançar

- Sem login: consulte registros publicados, altere cidade, filtros, mapa e link compartilhável.
- Com um usuário comum: envie relato de buraco contendo apenas informação de via pública, foto opcional e localização aproximada. Confira que aparece em "Meus relatos" como em análise, mas não aparece na lista pública.
- Com o administrador: aprove o relato na fila; confirme que o relato público não contém UID nem e-mail. Verifique o mapa, o contador e o link individual.
- Com usuário comum: confirme uma vez, sinalize reparo uma vez; confirme que repetir não altera contagem. Teste denúncia, usuário diferente e conta não autenticada.
- Com administrador: confira as denúncias nos cards, altere situação do relato para resolvida ou remova.
- Teste Firestore Rules Simulator: anônimo não lê envios privados, conta comum não aprova ou remove, não cria administrador, não falsifica UID, não incrementa contador sem voto atômico.
- Valide no Chrome Android, Safari iOS e desktop; permita pop-up do Google e GPS quando solicitado.

## Escopo e limites do piloto

- Foto é um JPEG compacto (máx. 48.000 caracteres, metadados originais descartados na conversão via canvas) armazenado no próprio relato. Isso não substitui bucket de mídia; monitorar cotas, qualidade e carga de rede. Excluir indexação das fotos.
- O feed mostra até 40 relatos recentes e a fila até 50 registros. Estatísticas e filtros consideram somente os registros carregados. Relatos aprovados são públicos; fila e UID são privados. O voto é limitado por conta e tipo, não por pessoa física.
- Moderador analisa dados pessoais no texto, conteúdo falso, duplicatas e fotos. Possível sinalização de reparo não muda automaticamente o status. Alô Cidade não é serviço municipal ou de emergência.
- GPS é arredondado e opcional; informe somente pontos públicos. A cidade é selecionada manualmente. O mapa usa tiles públicos do OpenStreetMap conforme atribuição e limites; para escala, contratar serviço de mapas adequado.
- App pode ser instalado como PWA em navegadores compatíveis. O shell local tem cache; consulta e autenticação precisam de rede. Sem envio real offline, push, agendamento de 24 horas, deduplicação automática ou Cloudflare nesta versão.
- Regras de segurança são protótipo a validar no simulador/emulador. Antes de divulgação ampla, testar abuso, impor controles adicionais como App Check e rate limiting, revisar cotas, políticas e privacidade/LGPD, definir canal de atendimento, retenção e exclusão dos dados. Não publicar telefone, endereço residencial, nome, placas ou rostos.
