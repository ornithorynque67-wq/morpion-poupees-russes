import { ShareLink } from "./ShareLink.tsx";

export function Invite({ code }: { code: string }) {
  return (
    <main className="home">
      <h1>Invitez votre adversaire</h1>
      <p className="lead">Envoyez-lui le lien ou dictez-lui ce code. La partie démarre dès son arrivée.</p>
      <p className="big-code" aria-label={`Code ${[...code].join(" ")}`}>{code}</p>
      <ShareLink link={`${location.origin}/p/${code}`} title="Morpion à poupées russes" />
      <p className="waiting" role="status"><span className="pulse" />En attente du deuxième joueur</p>
    </main>
  );
}
