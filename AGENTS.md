# Instructions aux agents

- Lire [SPEC.MD](SPEC.MD) avant toute intervention. C'est la référence fonctionnelle et technique.
- Respecter les décisions de l'utilisateur et les exigences de la spec. Ne pas committer SPEC.MD pendant les discussions préparatoires ; consigner les décisions finalisées dans un seul changement avec l'implémentation correspondante ou, si l'implémentation n'est pas encore demandée, à la clôture explicite de la discussion. Conserver les questions ouvertes et séparer propositions, exigences et décisions.
- Ne pas modifier le périmètre, la liturgie, les priorités ou le comportement sans justification ; signaler les hypothèses et divergences. Ne pas inventer de sources, de rangs ou de résultats de test.
- Utiliser Romcal et ses corrections sourcées ; préserver le commit amont figé et la reproductibilité, documenter toute montée de version. Ajouter des tests de non-régression pour chaque correction. Respecter les licences.
- Maintenir un seul workflow de build commun local/distant. Tester les changements, distinguer les tests réussis, échoués et non exécutés. Ne pas annoncer de réussite non vérifiée.
- Préserver les modes de simulation indépendants de l'horloge réelle, les images originales et les cadrages individuels. Vérifier la compatibilité Android/Samsung sur la cible.
- Ne jamais committer de secrets, données personnelles ou images privées. Garder les commits ciblés et les instructions de build à jour.

- Pour chaque livraison Android, viser un build terminé et vérifié avant de clore la réponse, fournir le lien de téléchargement de l'APK brut (extraire le ZIP Actions si possible), préciser la signature et les éventuels blocages. Voir SPEC.MD §14.

- Signature Android : ne livrer que l'APK dont le certificat unique correspond à android/signing-cert.sha256. Ne jamais substituer une clé debug ou modifier cette empreinte sans décision explicite de l'utilisateur. Voir SPEC.MD §15.

- À chaque livraison d'une nouvelle version, fournir un questionnaire interactif de validation physique (OK / KO / non testé, remarques), limité aux nouveautés de la version. Couvrir les risques de régression par des tests unitaires proportionnés, sans émulateur Android pour l’instant. Les régressions des fonctions déjà validées sont signalées au fil de l’usage. Consigner ensuite les résultats physiques dans SPEC.MD.

- Ne pas présenter de questionnaire de validation avant de fournir le lien de téléchargement de l'APK terminé, signé et vérifié de la version concernée.
