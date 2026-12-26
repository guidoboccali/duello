# Duello

Gioca su [GitHub Pages](https://guidoboccali.github.io/duello/) oppure apri `index.html` in un browser. Tutto il gioco è contenuto in quella pagina. La raccolta pubblica aggiuntiva richiede la connessione.

Scegli una delle due alternative toccando la scheda o usando le frecce della tastiera. Con **Annulla** puoi tornare anche alla finale. Da **Tabellone** puoi rivedere le scelte. In **Tornei** puoi riprendere le altre partite in corso e impostare il numero di partecipanti di una nuova partita.

## Condividere un torneo

1. Apri **Crea torneo**, inserisci un titolo e seleziona più foto insieme oppure incolla un nome per riga.
2. Scegli **Esporta file** per scaricare un unico JSON che contiene anche le immagini. Puoi farlo in seguito aprendo il torneo in **Tornei**.
3. Chi riceve il file può aprire **Importa**, scegliere il file e premere **Importa e gioca**. Il torneo viene aggiunto al browser. Le scelte di gioco restano separate dal file.

I tornei personali restano nel browser, anche sul sito pubblico. Salvane una copia prima di cancellare i dati del sito o cambiare dispositivo. Per condividere un torneo con tutti i visitatori, chi amministra il sito può aggiungere il JSON esportato alla [cartella tornei sul ramo gh-pages](https://github.com/guidoboccali/duello/upload/gh-pages/tornei). Dopo l'aggiornamento di Pages sarà disponibile da **Tornei → Sfoglia i tornei pubblici**. Questo pulsante usa l'elenco pubblico dei file del repository e appare solo sulla pagina del progetto. In caso di indisponibilità si può sempre scaricare il file e importarlo direttamente.

## Formato

Sono ammesse da 2 a 256 alternative. Se il numero non è una potenza di due, alcuni partecipanti estratti a sorte passano direttamente al secondo turno. Titolo fino a 95 caratteri, nomi fino a 80. Dimensione massima di 50 MiB. Il formato di Duello è JSON UTF-8 con estensione `.json` o `.uwu`.

```json
{
  "title": "Quale stagione preferisci?",
  "entries": ["Primavera", "Estate", "Autunno", "Inverno"]
}
```

Per una voce illustrata sostituisci il nome con un oggetto con i campi `name` e `image`. Il secondo contiene un data URL base64 JPEG, PNG, GIF o WebP. L'editor converte le foto in immagini statiche ridimensionate. Ecco un [esempio completo](tornei/creature-mitologiche.json).

## Sviluppo

Il file HTML include direttamente CSS, JavaScript, immagini e caratteri con relative licenze. Nessuna compilazione, chiave privata o libreria remota. GitHub Pages pubblica dalla radice del ramo `gh-pages`. Per aggiornare il sito, porta le modifiche di `main` anche su `gh-pages` conservando i tornei pubblicati. Per ospitarla a un indirizzo diverso, adatta `canBrowse()` e il percorso del catalogo in `browse()`.
