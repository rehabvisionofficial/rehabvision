// =============================================================================
// Texte français des politiques. Doit dire exactement la même chose que en.jsx.
// Traduction à faire relire par un locuteur natif ou un juriste.
// =============================================================================

import { Link } from 'react-router'
import { BUSINESS as B, PLANS, POLICY as P, mailto } from '../business'

const planLabel = (plan, i) =>
  plan.maxPatients ? `Jusqu’à ${plan.maxPatients} patients` : `Plus de ${PLANS[i - 1].maxPatients} patients`

export default {
  privacy: {
    title: 'Politique de confidentialité',
    Body: () => (
      <>
        <p>
          Cette politique explique quelles données personnelles {B.name} (« nous »), basé au Liban, collecte,
          pourquoi, qui peut les voir et quels sont vos choix. Pour toute question ou demande, écrivez
          à {mailto(B.privacyEmail)}.
        </p>

        <h2>Ce que nous collectons</h2>
        <ul>
          <li><b>Votre compte :</b> nom, adresse e-mail, si vous êtes patient ou physiothérapeute, et votre mot de passe. Nous ne conservons le mot de passe que sous forme de hachage irréversible, jamais le mot de passe lui-même.</li>
          <li><b>Réinitialisation du mot de passe :</b> si vous utilisez « Mot de passe oublié », nous vous envoyons par e-mail un lien à usage unique. Nous ne conservons qu’une version brouillée (hachée) de son code, et le lien expire après 30 minutes.</li>
          <li><b>Kinésithérapeutes :</b> un identifiant public (comme PT-ABC234) que nous créons pour vous identifier ; vous l’écrivez aussi dans la note de vos paiements Whish. Les patients vous rejoignent avec une invitation, pas avec cet identifiant.</li>
          <li><b>Patients :</b> le physiothérapeute auquel vous êtes lié, et les exercices qu’il vous attribue : exercice, côté, angles, amplitude sûre, nombre de répétitions, quand s’arrêter, et sa confirmation que vous êtes apte à faire l’exercice.</li>
          <li><b>Résultats des exercices :</b> pour chaque séance, l’exercice et le côté, le programme à ce moment-là, l’angle maximal atteint à chaque répétition et si l’objectif a été atteint, le nombre de répétitions, un score de douleur facultatif, ainsi que la date et l’heure.</li>
          <li><b>Données techniques :</b> votre adresse IP est gardée brièvement dans la mémoire du serveur pour limiter le nombre de requêtes par connexion. Elle n’est pas enregistrée dans notre base de données. Nos hébergeurs peuvent conserver leurs propres journaux.</li>
          <li><b>Facturation (physiothérapeutes et établissements uniquement) :</b> les informations nécessaires pour vous facturer et enregistrer vos paiements. Les paiements nous sont faits directement, en dehors de l’application ; nous ne voyons ni ne stockons jamais de numéro de carte dans l’application.</li>
          <li><b>Vérification des kinésithérapeutes :</b> les photos ou scans que vous envoyez de votre pièce d’identité ou passeport (recto et verso), un selfie en direct avec votre pièce d’identité, votre carte OPTL (recto et verso) et le reçu de cotisation de l’année, votre diplôme ou équivalence, et un justificatif de lieu de travail ; en option, assurance et certificats de formation. Nous conservons aussi votre téléphone, votre région d’exercice (utilisée aussi pour les demandes d’aide financière), le nom du cabinet, les langues dans lesquelles vous soignez, et la décision d’examen.</li>
          <li><b>Aide financière (kinésithérapeutes qui la demandent) :</b> les volets choisis et leurs justificatifs : déclaration et justificatifs de revenus, lettre de la municipalité ou du moukhtar, dates de diplôme, preuves de déplacement, de dégâts ou de blessure, lettres d’engagement ou de parrainage, et la décision.</li>
          <li><b>Paiements :</b> la formule choisie, la référence du transfert Whish Money que vous saisissez, le montant et la date jusqu’à laquelle vous avez payé.</li>
          <li><b>Douleur et incidents :</b> après une séance, le patient peut noter sa douleur de 0 à 10 et décrire un problème. Votre kinésithérapeute le voit avec la séance.</li>
          <li><b>Votre région (patients, facultatif) :</b> à l’inscription, un patient peut choisir sa région. Nous l’utilisons pour afficher d’abord cette région sur la page Kinésithérapeutes ; les kinésithérapeutes ne la voient pas. Pour la modifier ou la supprimer, écrivez à {mailto(B.privacyEmail)}.</li>
          <li><b>Liste d’attente (patients, facultatif) :</b> si vous rejoignez la liste d’attente, nous conservons la date de votre inscription et celle de notre dernier e-mail, et nous utilisons votre région et votre adresse e-mail pour vous prévenir quand un kinésithérapeute y accepte de nouveaux patients. Nous pouvons dire aux kinésithérapeutes combien de personnes attendent dans chaque région, jamais qui elles sont. Vous quittez la liste en vous reliant à un kinésithérapeute, ou à tout moment dans l’application ou avec le lien de notre e-mail.</li>
        </ul>
        <p>Les programmes d’exercices et les résultats sont des <b>données de santé</b>. Nous les utilisons uniquement pour faire fonctionner le service pour vous et votre physiothérapeute.</p>

        <h2>Programmes, messages et rappels</h2>
        <ul>
          <li><b>Programmes.</b> Chaque version de votre programme publiée par votre kinésithérapeute : exercices, séries, repos, consignes, jours prévus, dates et pauses, et si vous l’avez ouverte. Les anciennes versions sont conservées pour que les résultats passés restent liés au programme suivi.</li>
          <li><b>Après un exercice.</b> Comment il s’est terminé, combien de fois et combien de temps la caméra vous a perdu de vue, s’il a été mesuré par la caméra ou noté à la main et, seulement si vous répondez, la difficulté et ce qui vous a gêné. Si vous sautez un jour, nous gardons la date et la raison choisie.</li>
          <li><b>Messages.</b> Ce que vous et votre kinésithérapeute vous écrivez, et quand c’est envoyé et vu. Si vous mettez fin au lien, vous gardez vos messages et il ne peut plus les ouvrir.</li>
          <li><b>Suivi.</b> Quand votre kinésithérapeute a marqué un de vos signalements comme vu ou traité.</li>
          <li><b>Notes privées et modèles des kinésithérapeutes.</b> Dans l’application, seul le kinésithérapeute qui a écrit une note sur un patient peut la lire. Les patients peuvent nous interroger à ce sujet à l’adresse ci-dessus. Les modèles de programme ne contiennent aucune donnée de patient.</li>
          <li><b>Votre objectif personnel et vos choix d’affichage.</b> Vous seul les voyez.</li>
          <li><b>Rappels.</b> Les notifications sont désactivées tant que vous ne les activez pas. Nous gardons alors les heures et le fuseau horaire choisis, une adresse créée par votre navigateur pour chaque appareil, et les rappels envoyés, pour ne jamais envoyer deux fois le même. Les notifications passent par le service de l’éditeur de votre navigateur (par exemple Google, Apple, Mozilla ou Microsoft). Elles disent seulement qu’il y a du nouveau : aucun nom, exercice ni détail de santé. Les désactiver ou vous déconnecter supprime cet appareil.</li>
        </ul>

        <h2>Ce que nous ne collectons pas</h2>
        <ul>
          <li><b>Aucune vidéo ni photo de vos exercices.</b> L’image de la caméra est analysée sur votre propre appareil pour mesurer l’angle de votre articulation. Elle n’est jamais envoyée ni enregistrée. Seuls les résultats et signalements ci-dessus sont envoyés.</li>
          <li><b>Aucun pistage.</b> {B.name} n’utilise aucun outil d’analyse, de publicité ou de réseaux sociaux, et ne dépose aucun cookie. Voir <Link to="/cookies">Cookies et stockage</Link>.</li>
          <li>Nous ne vendons pas vos données et ne les utilisons pas à des fins publicitaires.</li>
        </ul>

        <h2>Qui peut voir vos données</h2>
        <ul>
          <li><b>Votre physiothérapeute</b>, une fois que vous êtes lié à lui : votre nom, votre adresse e-mail, les exercices attribués, vos résultats d’exercices, vos messages échangés, les problèmes, douleurs, questions et jours sautés que vous signalez, et une liste de ce qu’il doit revoir. Il voit tous les résultats de la période où vous êtes liés ; de ceux d’avant, seulement ceux qui font partie de vos 50 plus récents. Si vous retirez votre physiothérapeute, il ne peut plus voir aucune de vos données dans {B.name}, et vos exercices attribués sont supprimés.</li>
          <li><b>Les patients</b> qui ouvrent l’invitation d’un physiothérapeute voient son nom et son identifiant.</li>
          <li><b>Les prestataires</b> qui font fonctionner le service pour nous : Vercel (héberge le site), Render (fait fonctionner notre serveur), notre base de données MongoDB privée, OpenRouter (fait fonctionner l’assistant IA, voir plus bas), Cloudflare R2 (stockage privé des documents, photos et vidéos envoyés) et notre fournisseur d’e-mail (envoie les e-mails de l’application, comme la réinitialisation du mot de passe, et transmet les messages d’avis à notre équipe). Ils ne peuvent utiliser les données que pour nous fournir leur service.</li>
          <li>Les autorités, uniquement lorsque la loi nous y oblige.</li>
          <li><b>Notre équipe d’examen</b> voit les documents de vérification et d’aide des kinésithérapeutes, uniquement pour décider. Avec votre accord, nous pouvons les vérifier auprès de l’Ordre des physiothérapeutes (OPTL) ou de l’émetteur, et auditer environ 10 % des dossiers d’aide acceptés chaque trimestre.</li>
          <li><b>Les patients connectés</b> voient le nom, la région, le cabinet, les langues et le badge vérifié des kinésithérapeutes qui choisissent d’apparaître dans l’annuaire.</li>
        </ul>

        <h2>Page Kinésithérapeutes, notes et mise en avant</h2>
        <ul>
          <li><b>Profils publics.</b> Un kinésithérapeute vérifié qui accepte d’être visible montre aux patients connectés son nom, sa photo, son titre, sa région et son quartier (jamais une adresse précise), son cabinet et, s’il le souhaite, l’adresse du cabinet et un lien vers une carte, ses années d’expérience, ses spécialités, ses langues, une courte présentation, les visites à domicile et le suivi en ligne, sa note moyenne et les avis de patients qu’il choisit de mettre en avant. Son numéro de téléphone n’apparaît que sous forme de bouton WhatsApp, et seulement s’il l’active. Il peut tout modifier ou masquer à tout moment.</li>
          <li><b>Les photos de profil</b> sont recadrées et réduites sur l’appareil du kinésithérapeute, puis conservées dans notre stockage privé. Elles sont affichées par un lien qui change à chaque nouvelle photo, et supprimées quand elles sont remplacées ou retirées. Notre équipe de vérification peut retirer une photo qui enfreint nos règles.</li>
          <li><b>Notes et avis.</b> Un patient peut noter un kinésithérapeute après une séance terminée avec lui. Les étoiles comptent dans la note moyenne publique de ce kinésithérapeute (affichée à partir de {P.minRatings} notes). Un avis est montré aux patients connectés avec le prénom et l’initiale du patient, ou comme « Anonyme », selon son choix, et n’est mis en avant sur le profil que si le patient l’a accepté. Nous n’affichons ni n’envoyons jamais l’adresse e-mail d’un patient. Une note reste si le patient retire ensuite ce kinésithérapeute ; le patient peut la modifier ou la supprimer à tout moment.</li>
          <li><b>E-mails de notes.</b> Le kinésithérapeute reçoit un e-mail pour chaque note nouvelle ou modifiée, avec les étoiles, l’avis et le choix d’affichage du patient, dans la langue de l’application qu’il utilise. Nous enregistrons cette langue avec chaque compte pour écrire à chacun dans sa langue.</li>
          <li><b>Signalements.</b> Quand quelqu’un signale un avis, notre équipe de vérification voit l’avis, la raison et l’auteur du signalement, uniquement pour décider de le conserver, de le masquer ou de supprimer la note.</li>
          <li><b>Paiements de mise en avant.</b> Pour une mise en avant, nous conservons la région, le nombre de jours, le montant, la référence du virement Whish et les dates, comme pour les paiements d’abonnement.</li>
        </ul>

        <h2>Retours, vidéos d’exercices et notre équipe d’examen</h2>
        <ul>
          <li><b>Retours.</b> Lorsque vous nous envoyez un retour (un problème, une idée, un commentaire ou une demande d’aide), nous conservons votre message, son type, si vous êtes patient ou kinésithérapeute, la date, la réponse de notre équipe et s’il a été traité. Notre équipe d’examen le lit pour vous répondre et améliorer {B.name}. Nous le conservons tant que votre compte est ouvert. Nous envoyons aussi votre message, avec votre nom, votre adresse e-mail et votre type de compte, à la boîte e-mail de notre équipe pour qu’elle puisse vous répondre.</li>
          <li><b>Assistant IA.</b> L’assistant de l’espace « Aide » est facultatif. Quand vous l’utilisez, vos messages, votre prénom, le fait que vous soyez patient ou kinésithérapeute et la langue de l’application sont envoyés via OpenRouter à un fournisseur de modèle d’IA (le modèle peut changer), qui peut se trouver hors de votre pays. Les modèles gratuits peuvent conserver ce que vous écrivez ou l’utiliser pour améliorer leurs modèles : n’écrivez donc ni données de santé, ni mot de passe, ni autre information personnelle. Nous ne conservons pas la conversation sur notre serveur ; votre navigateur la garde seulement jusqu’à la fermeture de l’onglet. Les réponses sont rédigées par une IA et peuvent être erronées. Si vous transmettez une question à notre équipe, elle est traitée comme un avis.</li>
          <li><b>Création d’exercices par IA (kinésithérapeutes).</b> Si un kinésithérapeute demande à l’IA de préparer un exercice, la description qu’il écrit et la langue de l’application sont envoyées via OpenRouter à un fournisseur de modèle d’IA, de la même manière et avec les mêmes limites que l’assistant ci-dessus. Il est demandé aux kinésithérapeutes de ne pas écrire de nom de patient ni d’information de santé. Nous ne gardons que l’exercice vérifié et enregistré par le kinésithérapeute, pas la description.</li>
          <li><b>Vidéos, photos et liens d’exercices.</b> Un kinésithérapeute peut ajouter à un exercice des vidéos (filmées dans l’application ou importées, jusqu’à 50 Mo), des photos, des PDF et des liens. Seuls les patients de ce kinésithérapeute les voient. Les fichiers sont gardés dans notre stockage privé et supprimés quand le kinésithérapeute les retire. Les kinésithérapeutes ne doivent filmer des patients qu’avec leur accord.</li>
          <li><b>YouTube.</b> Lorsqu’une page affiche une vidéo YouTube, votre navigateur la charge depuis le service de confidentialité renforcée de YouTube (youtube-nocookie.com) : Google reçoit donc votre adresse IP et les informations de votre navigateur. Dès que vous la lancez, YouTube peut enregistrer des éléments dans votre navigateur selon la politique de confidentialité de Google. Les clips envoyés n’utilisent pas YouTube.</li>
          <li><b>Vimeo.</b> Quand une page affiche une vidéo Vimeo, votre navigateur la charge depuis le lecteur de Vimeo avec le suivi désactivé (dnt=1) : Vimeo reçoit votre adresse IP et des informations sur votre navigateur, selon sa propre politique de confidentialité. Les autres liens ouvrent l’autre site dans un nouvel onglet, selon ses propres règles.</li>
          <li><b>Exercices créés par les kinésithérapeutes.</b> Un kinésithérapeute peut créer ses propres exercices (nom, instructions, angles et positions du modèle du corps). Lui seul peut les voir et les attribuer, sauf s’il en propose un pour la liste commune ; notre équipe d’examen le voit alors pour décider.</li>
          <li><b>La vue kinésithérapeutes de notre équipe d’examen.</b> Pour gérer la vérification, les abonnements, l’aide financière et l’assistance, notre équipe d’examen voit le compte de chaque kinésithérapeute à un seul endroit : profil, vérification, formule et paiements, aide, documents, et nombre de patients et d’exercices propres. Elle ne voit que des nombres, jamais le nom ou les résultats des patients.</li>
          <li><b>Décisions sur les comptes.</b> Si notre équipe bannit un compte ou modifie un abonnement à la main, nous conservons la date, le motif et la personne qui a décidé. Un kinésithérapeute banni ne peut plus se connecter et n’apparaît plus aux patients.</li>
        </ul>

        <h2>Pourquoi nous les utilisons (base légale)</h2>
        <ul>
          <li>Compte et facturation : pour fournir le service auquel vous vous êtes inscrit.</li>
          <li>Données de santé (programmes et résultats) : avec votre consentement explicite, donné lors de la création d’un compte patient. Vous pouvez le retirer à tout moment en retirant votre physiothérapeute ou en nous demandant de supprimer votre compte. Le retrait ne remet pas en cause l’utilisation antérieure.</li>
          <li>Adresse IP pour la limitation des requêtes : pour garder le service sûr et disponible.</li>
          <li>Retours, décisions sur les comptes et dossiers d’examen : pour vous répondre, protéger le service et appliquer nos conditions.</li>
          <li>Assistant IA : pour répondre aux questions que vous choisissez de lui poser (facultatif ; vous pouvez toujours écrire à notre équipe).</li>
        </ul>
        <p>Nous respectons la loi libanaise n° 81 de 2018 relative aux transactions électroniques et aux données personnelles et, pour les utilisateurs dans l’Union européenne, le Règlement général sur la protection des données (RGPD).</p>

        <h2>Où vos données sont stockées</h2>
        <p>Nos serveurs et notre base de données peuvent se trouver hors de votre pays. Lorsque la loi l’exige, nous mettons en place des garanties appropriées pour ces transferts.</p>

        <h2>Retour vocal</h2>
        <p>Le coach prononce de courtes phrases (comme « Bien »). En français, anglais, espagnol et italien, ce sont des enregistrements générés par ordinateur et hébergés sur notre site. Dans les autres langues, ou si un enregistrement ne peut pas être lu, le coach utilise la synthèse vocale intégrée à votre navigateur. Certains navigateurs utilisent pour cela un service vocal en ligne de leur éditeur. Ces phrases sont les mêmes pour tous et ne contiennent aucune donnée personnelle.</p>

        <h2>Durée de conservation</h2>
        <p>Nous conservons votre compte et vos résultats tant que votre compte est ouvert. Lorsque vous nous demandez de supprimer votre compte, nous le supprimons avec ses résultats dans un délai de {P.deletionDays} jours, sauf les documents que la loi nous oblige à garder (comme les factures).</p>
        <p>Les documents de vérification et d’aide sont conservés tant que votre compte est ouvert, pour la revérification annuelle et l’audit de l’aide. À la fin d’une période d’aide, nous supprimons ses documents dans les 12 mois, sauf si un audit ou un litige l’exige.</p>

        <h2>Vos droits</h2>
        <p>Vous pouvez demander à consulter les données que nous détenons sur vous, à les corriger, à les supprimer, à en recevoir une copie, ou à vous opposer à leur utilisation ou à la limiter. Pour toute demande, y compris la fermeture de votre compte, écrivez à {mailto(B.privacyEmail)}. Nous répondons dans un délai de {P.deletionDays} jours. Si vous n’êtes pas satisfait, vous pouvez saisir l’autorité de protection des données de votre lieu de résidence.</p>

        <h2>Sécurité</h2>
        <p>Les mots de passe ne sont conservés que sous forme de hachage. Dans l’application, il faut se connecter pour voir des données personnelles, et les données d’un patient ne sont visibles que par ce patient et son physiothérapeute lié. Notre équipe et nos prestataires n’accèdent aux données que lorsque c’est nécessaire pour faire fonctionner ou réparer le service. Aucun système n’est totalement sûr ; si une violation vous concerne, nous vous en informerons comme la loi l’exige.</p>

        <h2>Enfants</h2>
        <p>Les patients de moins de {P.adultAge} ans ne peuvent utiliser {B.name} que sous la surveillance d’un parent ou tuteur, qui crée et gère le compte et donne les consentements au nom de l’enfant.</p>

        <h2>Modifications</h2>
        <p>Nous mettrons cette page à jour lorsque les données collectées changeront, et modifierons la date en haut de page.</p>
      </>
    ),
  },

  terms: {
    title: 'Conditions d’utilisation',
    Body: () => (
      <>
        <p>
          Ces conditions s’appliquent à l’utilisation de {B.name}, basé au Liban. En créant un compte, vous les acceptez,
          ainsi que la <Link to="/privacy">Politique de confidentialité</Link> et, pour les physiothérapeutes et
          établissements, la <Link to="/pricing">Politique de tarifs, résiliation et remboursement</Link>.
        </p>

        <h2>Ce qu’est {B.name}</h2>
        <p>Un outil qui permet à un physiothérapeute d’attribuer des exercices à domicile et au patient de les faire devant une caméra, avec un retour visuel et vocal sur l’angle de l’articulation et les répétitions.</p>

        <h2>Pas un avis médical, pas pour les urgences</h2>
        <ul>
          <li>{B.name} ne pose aucun diagnostic, ne traite aucune affection et ne remplace pas votre physiothérapeute ou votre médecin.</li>
          <li>Les angles mesurés par la caméra sont des estimations. Ils peuvent être faux à cause de l’éclairage, de la position de la caméra, des vêtements ou de la partie du corps visible.</li>
          <li>Suivez les instructions de votre physiothérapeute. Arrêtez et demandez conseil si vous ressentez une douleur ou de nouveaux symptômes, ou si votre programme indique de vous arrêter.</li>
          <li>En cas d’urgence, appelez le numéro d’urgence local.</li>
        </ul>

        <h2>Votre compte</h2>
        <ul>
          <li>Donnez des informations exactes et gardez votre mot de passe secret. Un compte est destiné à une seule personne.</li>
          <li>Les patients de moins de {P.adultAge} ans ne peuvent utiliser {B.name} que sous la surveillance d’un parent ou tuteur, responsable du compte.</li>
        </ul>

        <h2>Kinésithérapeutes et établissements</h2>
        <ul>
          <li>Vous devez être qualifié et autorisé à exercer là où vous soignez vos patients.</li>
          <li>Vous êtes responsable des exercices, angles, amplitudes sûres et critères d’arrêt que vous attribuez, et de confirmer que chaque patient est apte à les faire.</li>
          <li>Utilisez les données des patients uniquement pour les soigner, en respectant les règles professionnelles et de protection des données de santé qui vous concernent.</li>
          <li>Les abonnements, la résiliation et les remboursements sont régis par la <Link to="/pricing">Politique de tarifs, résiliation et remboursement</Link>.</li>
          <li><b>Vérification :</b> les patients ne peuvent vous trouver et vous ajouter qu’une fois vos documents vérifiés par notre équipe. Nous les revérifions chaque année, avec un délai de grâce de 30 jours. Nous pouvons suspendre un compte dont les documents sont faux ou expirés.</li>
          <li><b>Soins à distance :</b> {B.name} accompagne les exercices à domicile que vous prescrivez. Assurez-vous que tout suivi à distance est permis par les règles qui s’appliquent à vous ; World Physiotherapy indique que la télésanté n’est pas autorisée au Liban, demandez donc un avis écrit avant de proposer un traitement à distance.</li>
          <li><b>L’aide financière</b> est décidée par notre équipe. De faux documents entraînent le retrait de l’aide et l’impossibilité de la redemander pendant 12 mois.</li>
        </ul>

        <h2>Notes, avis et mises en avant</h2>
        <ul>
          <li>Les notes doivent être honnêtes et porter sur vos propres soins. N’écrivez ni insultes, ni menaces, ni propos discriminatoires, ni informations de santé sur d’autres personnes, ni coordonnées personnelles, ni publicité.</li>
          <li>Les kinésithérapeutes ne doivent rien offrir aux patients (remises, cadeaux, séances gratuites) en échange d’une note, ne doivent pas se noter eux-mêmes et ne doivent pas pousser un patient à modifier sa note.</li>
          <li>Notre équipe de vérification peut masquer un avis, supprimer une note abusive ou fausse, et retirer une photo de profil qui n’est pas une photo claire et professionnelle du kinésithérapeute.</li>
          <li>« Mis en avant » est un placement payant, ou offert par notre équipe. Les kinésithérapeutes mis en avant apparaissent en premier dans leur région, dans un ordre aléatoire, toujours avec la mention « Mis en avant ». Ce n’est pas une recommandation de {B.name} et cela ne change ni les notes ni la vérification.</li>
        </ul>

        <h2>Prix</h2>
        <p>{B.name} est gratuit pour les patients. Les kinésithérapeutes paient une formule mensuelle, par transfert Whish Money, que nous confirmons. Formules, remises, aide et remboursements sont expliqués dans la <Link to="/pricing">politique de tarifs, résiliation et remboursement</Link>.</p>

        <h2>Utilisation acceptable</h2>
        <p>N’utilisez pas le service de manière abusive : pas d’accès aux comptes ou données d’autrui, pas de tentative de le casser ou de le surcharger, rien d’illégal.</p>

        <h2>Disponibilité et modifications</h2>
        <p>Nous faisons en sorte que {B.name} fonctionne, mais ne pouvons pas garantir qu’il sera toujours disponible ou sans erreur. Nous pouvons modifier ou arrêter des fonctionnalités, et mettrons ces conditions à jour en conséquence.</p>

        <h2>Responsabilité</h2>
        <p>Nous ne sommes pas responsables des pertes causées par l’utilisation d’exercices ou de mesures contre l’avis de votre physiothérapeute, ou par des événements hors de notre contrôle. Rien dans ces conditions ne limite une responsabilité que la loi ne permet pas de limiter, ni vos droits de consommateur.</p>

        <h2>Fin de l’utilisation</h2>
        <p>Vous pouvez cesser d’utiliser {B.name} à tout moment et nous demander de supprimer votre compte ({mailto(B.privacyEmail)}). Nous pouvons suspendre un compte qui enfreint ces conditions.</p>

        <h2>Droit applicable et contact</h2>
        <p>Ces conditions sont régies par le droit libanais, et les litiges relèvent des tribunaux libanais compétents, sans préjudice des droits que vous tenez de la loi de votre pays de résidence. Questions : {mailto(B.email)}.</p>
      </>
    ),
  },

  pricing: {
    title: 'Tarifs, résiliation et remboursements',
    Body: () => (
      <>
        <p>{B.name} est <b>gratuit pour les patients</b>. Chaque kinésithérapeute paie une formule mensuelle selon son nombre de patients actifs. Vous payez par transfert Whish Money et saisissez la référence du reçu dans l’application ; nous la confirmons sous 1 jour ouvré.</p>

        <h2>Tarifs</h2>
        <table className="data-table">
          <thead><tr><th>Patients liés en même temps</th><th>Prix par physiothérapeute</th></tr></thead>
          <tbody>
            {PLANS.map((plan, i) => (
              <tr key={plan.price}><td>{planLabel(plan, i)}</td><td>{plan.price} $ par mois</td></tr>
            ))}
          </tbody>
        </table>
        <p>Les prix sont en dollars américains. Chaque partie paie ses propres frais bancaires ou de transfert. Si une taxe s’applique, elle figure sur la facture. Un établissement paie le même prix pour chacun de ses physiothérapeutes, sauf accord écrit contraire.</p>

        <h2>Aide financière</h2>
        <ul>
          <li>Cinq volets peuvent réduire le prix : début de carrière (diplômé depuis moins de 24 mois, accordé une fois), difficultés de revenus (selon vos revenus nets d’exercice), guerre ou déplacement (cabinet, domicile ou activité touchés), engagement de soins solidaires (séances gratuites ou réduites pour des patients à faibles revenus orientés) et places parrainées (payées par une ONG, le ministère de la Santé publique, l’OPTL ou une université).</li>
          <li>Lors de votre demande, vous confirmez où se trouve votre cabinet. Les prix habituels et les besoins de votre région comptent dans notre décision, même sans autre volet, et votre justificatif de lieu de travail confirme la région.</li>
          <li>Les remises sont plafonnées, et le prix ne descend jamais sous 6 $ par mois, sauf si un parrain paie votre place.</li>
          <li>Nous décidons sous 5 jours ouvrés, sur la base de vos documents. Les remises importantes sont vérifiées par deux examinateurs. L’aide dure 6 mois et se renouvelle avec de nouveaux justificatifs.</li>
        </ul>

        <h2>Paiement annuel, pilote et parrainage</h2>
        <ul>
          <li>Payez 12 mois d’avance pour le prix de 10.</li>
          <li>Les kinésithérapeutes du pilote paient aussi moitié prix pendant 12 mois après le premier mois gratuit.</li>
          <li>Recommandez un autre kinésithérapeute avec votre identifiant public : vous recevez chacun un mois offert une fois son compte vérifié.</li>
        </ul>

        <h2>Mise en avant</h2>
        <ul>
          <li>Un kinésithérapeute vérifié dont le profil public est complet peut être mis en avant en haut de la page Kinésithérapeutes, dans sa propre région d’exercice, pendant {P.featureDays} jours.</li>
          <li>Le prix part du tarif d’1 jour affiché dans l’application avant de payer, et baisse par jour pour les durées plus longues (3, 7, 14 et 30 jours). L’aide financière ne s’applique pas.</li>
          <li>Vous payez par virement Whish Money. La mise en avant commence quand nous confirmons le paiement, ou à la première date où une place est libre : seuls quelques kinésithérapeutes (actuellement {P.featureSlots}) sont mis en avant par région en même temps. L’application indique cette date avant le paiement.</li>
          <li><b>Remboursements :</b> une mise en avant n’est pas remboursée une fois commencée. Avant son début, vous pouvez demander un remboursement complet. Si nous ne trouvons pas votre paiement, la mise en avant ne commence pas et nous vous prévenons. Si nous annulons une mise en avant en cours sans que vous ayez enfreint les <Link to="/terms">Conditions</Link>, nous remboursons les jours non utilisés.</li>
        </ul>

        <h2>Facturation</h2>
        <ul>
          <li><b>Avant de payer :</b> créer un compte et utiliser la démo est gratuit. Vos documents doivent être approuvés dans les {P.verifyDays} jours suivant l’inscription ; le temps que nous mettons à les vérifier ne compte pas. Ensuite, la démo est fermée, votre compte est conservé et vous pouvez toujours envoyer vos documents. Une fois approuvé, vous avez {P.exploreDays} jours pour découvrir l’application et créer des exercices. Ensuite, vous payez pour continuer. Vous pouvez inviter des patients une fois le paiement effectué.</li>
          <li><b>Pilote :</b> seuls les kinésithérapeutes acceptés dans le pilote reçoivent {P.trialDays} jours gratuits, comptés à partir de l’approbation de leurs documents.</li>
          <li>Vous êtes facturé chaque mois, d’avance, à partir du jour où votre abonnement commence.</li>
          <li>Un changement de formule prend effet immédiatement. Vous ne pouvez passer à une formule plus petite que si vos patients actuels y tiennent. Le nouveau prix s’applique à partir de votre prochain paiement ; le mois déjà payé n’est ni refacturé ni remboursé.</li>
          <li>Vous ne pouvez pas lier plus de patients que votre formule ne le permet ; choisissez d’abord une formule plus grande dans Formule et paiement.</li>
        </ul>

        <h2>Résiliation</h2>
        <ul>
          <li>Vous pouvez résilier à tout moment en écrivant à {mailto(B.email)}. Il n’y a ni durée minimale ni frais de résiliation.</li>
          <li>La résiliation prend effet à la fin du mois déjà payé. Vous gardez un accès complet jusque-là et n’êtes plus facturé.</li>
          <li>Ensuite, nous pouvons limiter votre compte : vous ne pourrez plus lier de nouveaux patients ni attribuer d’exercices jusqu’à un nouvel abonnement. Vos patients gardent leur compte gratuit et leurs propres résultats.</li>
        </ul>

        <h2>Remboursements</h2>
        <ul>
          <li><b>Garantie du premier paiement :</b> si vous êtes nouveau sur {B.name}, vous pouvez obtenir le remboursement intégral de votre premier paiement en le demandant dans les {P.moneyBackDays} jours suivant ce paiement.</li>
          <li><b>Toujours remboursés :</b> les paiements en double, les erreurs de facturation et tout prélèvement fait après la prise d’effet de votre résiliation.</li>
          <li><b>Longues interruptions :</b> si {B.name} est indisponible plus de {P.outageHours} heures d’affilée à cause d’un problème de notre côté, nous remboursons ou créditons ces jours au prorata, sur demande.</li>
          <li><b>Si nous arrêtons le service</b> ou fermons votre compte sans que vous ayez enfreint les <Link to="/terms">Conditions</Link>, nous remboursons la partie non utilisée du mois payé.</li>
          <li>Sinon, les mois commencés ne sont pas remboursés, y compris en cas de résiliation en cours de mois.</li>
          <li>Les comptes fermés pour non-respect des Conditions ne sont pas remboursés pour le mois en cours.</li>
        </ul>

        <h2>Demander un remboursement</h2>
        <p>Écrivez à {mailto(B.email)} dans les {P.refundRequestDays} jours suivant le paiement, en indiquant votre nom et la date du paiement. Nous répondons sous {P.refundReplyDays} jours ouvrables et versons les remboursements acceptés sous {P.refundPayDays} jours, si possible par le même moyen de paiement.</p>

        <h2>Retard de paiement</h2>
        <p>Si votre période payée, ou votre premier mois gratuit, se termine et que vous n’avez pas payé dans les {P.latePaymentDays} jours, votre compte est mis en pause jusqu’au paiement : vous pouvez toujours vous connecter, voir vos patients et les retirer, et vos patients continuent leurs exercices actuels, mais vous ne pouvez ni lier de nouveaux patients ni modifier les programmes d’exercices. Pendant la pause, aucun nouveau patient ne peut se lier à vous. Nous ne supprimons jamais les données des patients à cause d’un retard de paiement.</p>

        <h2>Changements de prix</h2>
        <p>Nous vous écrirons au moins {P.priceNoticeDays} jours avant tout changement de prix. Le nouveau prix s’applique à partir du premier mois de facturation suivant l’avis, et vous pouvez résilier avant.</p>

        <h2>Vos droits</h2>
        <p>Rien dans cette politique ne limite les droits que vous tenez des lois de protection des consommateurs qui vous sont applicables.</p>
      </>
    ),
  },

  cookies: {
    title: 'Cookies et stockage',
    Body: () => (
      <>
        <p>{B.name} ne dépose <b>aucun cookie</b> et n’utilise aucun outil d’analyse, de publicité ou de pistage tiers. Il enregistre quelques éléments dans le stockage local de votre navigateur, uniquement pour que les fonctions que vous utilisez marchent :</p>
        <table className="data-table">
          <thead><tr><th>Élément</th><th>À quoi il sert</th><th>Quand il est supprimé</th></tr></thead>
          <tbody>
            <tr><td><code>authToken</code></td><td>Vous garde connecté</td><td>À la déconnexion, ou quand la connexion expire</td></tr>
            <tr><td><code>pendingSessions</code></td><td>Résultats enregistrés hors ligne, pour les envoyer plus tard</td><td>Dès qu’ils sont envoyés</td></tr>
            <tr><td><code>appLanguage</code></td><td>La langue choisie pour l’application</td><td>Quand vous effacez les données du navigateur</td></tr>
            <tr><td><code>routineDraft</code></td><td>Les répétitions déjà comptées, pour ne pas les perdre si la page se ferme</td><td>Quand l’exercice est enregistré</td></tr>
            <tr><td><code>draft</code> <code>programDraft</code></td><td>Un message ou un programme pas encore envoyé</td><td>Quand vous l’envoyez, vous déconnectez ou fermez l’onglet</td></tr>
            <tr><td><code>supportChat</code> <code>welcomedBack</code> <code>pendingInvite</code></td><td>Votre discussion avec l’assistant, un message d’accueil fermé et l’invitation ouverte</td><td>Quand vous fermez l’onglet</td></tr>
            <tr><td><code>demoState</code> <code>demoTipsSeen</code> <code>demoTipsOff</code></td><td>Les données fictives et les conseils de la démo pour kinésithérapeutes</td><td>Quand vous effacez les données du navigateur</td></tr>
            <tr><td><code>coachLanguage</code></td><td>La langue du coach que vous avez choisie</td><td>Quand vous effacez les données du navigateur</td></tr>
            <tr><td><code>storageNoticeSeen</code></td><td>Retient que vous avez fermé l’avis sur le stockage</td><td>Quand vous effacez les données du navigateur</td></tr>
            <tr><td><code>physiosRegion</code></td><td>La région choisie sur la page Kinésithérapeutes</td><td>Quand vous effacez les données du navigateur</td></tr>
          </tbody>
        </table>
        <p>Si votre kinésithérapeute ajoute une vidéo YouTube à un exercice, elle est chargée depuis youtube-nocookie.com. Dès que vous la lancez, YouTube peut enregistrer ses propres éléments dans votre navigateur selon la politique de confidentialité de Google ; {B.name} ne peut ni les lire ni les contrôler. Voir la <Link to="/privacy">Politique de confidentialité</Link>.</p>
        <p>Les vidéos Vimeo sont chargées depuis player.vimeo.com avec le suivi désactivé. Quand vous en lancez une, Vimeo peut enregistrer les éléments nécessaires à la lecture selon sa propre politique de confidentialité ; {B.name} ne peut ni les lire ni les contrôler.</p>
        <p>Ces éléments sont strictement nécessaires au service que vous avez demandé ; nous ne demandons donc pas votre consentement. Si nous ajoutons un jour des cookies facultatifs ou un outil d’analyse, nous vous demanderons d’abord votre consentement et vous pourrez refuser.</p>
        <p>Vous pouvez supprimer ces éléments à tout moment dans les réglages de votre navigateur (pour ce site : effacer les données du site). Vous serez alors déconnecté, et les résultats non encore envoyés seront perdus.</p>
      </>
    ),
  },

  accessibility: {
    title: 'Accessibilité',
    Body: () => (
      <>
        <p>Nous voulons que tout le monde, y compris les personnes qui ont mal, les personnes âgées et les personnes en situation de handicap, puisse utiliser {B.name}. Nous visons le niveau AA des Règles pour l’accessibilité des contenus Web (WCAG) 2.2.</p>
        <h2>Ce que nous avons fait</h2>
        <ul>
          <li>Texte de grande taille par défaut (18 px), couleurs très contrastées et boutons d’au moins 44 pixels de haut.</li>
          <li>Tout est utilisable au clavier, avec un contour de focus bien visible.</li>
          <li>Les champs ont des libellés visibles, et les erreurs sont expliquées par des mots, pas seulement par la couleur.</li>
          <li>Le coach énonce ses retours à voix haute : pas besoin de regarder l’écran.</li>
          <li>Les animations sont réduites si votre appareil est réglé pour limiter les mouvements.</li>
          <li>L’application, le coach d’exercices et ces politiques sont disponibles en huit langues : arabe (de droite à gauche), arménien occidental, anglais, français, espagnol, allemand, italien et turc.</li>
        </ul>
        <h2>Limites connues</h2>
        <ul>
          <li>Le coach a besoin d’une caméra et qu’une partie suffisante de votre corps soit visible pour mesurer les angles.</li>
          <li>Quelques rares messages techniques du serveur, qui n’apparaissent que si un problème survient dans l’application, sont uniquement en anglais.</li>
          <li>Le site n’a pas encore été audité par un expert indépendant en accessibilité.</li>
        </ul>
        <h2>Signaler un problème</h2>
        <p>Si quelque chose est difficile à utiliser, écrivez à {mailto(B.email)} en précisant la page et ce qui s’est passé. Nous vous répondrons et travaillerons à une correction.</p>
      </>
    ),
  },
}
