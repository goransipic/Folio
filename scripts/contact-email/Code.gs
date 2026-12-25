// Emails new contact form messages (Firestore contactMessages, saved by assets/js/contact.js).
// Runs in Google Apps Script under the dizajnfolio account, so it needs no Firebase billing.
// Install: paste this file and appsscript.json into a script.google.com project, run setup() once.

const PROJECT_ID = "folio-af776";
const MAIL_TO = "Folio Dizajn <dizajnfolio@gmail.com>";
const CHECK_EVERY_MINUTES = 5;
const LAST_KEY = "lastCreateTime";

// createdAt comes from the visitor's clock, so look back further than the last email
const CLOCK_SLACK_MS = 2 * 24 * 60 * 60 * 1000;

function setup() {
  const props = PropertiesService.getScriptProperties();
  // First install starts from now: older messages are not emailed
  if (!props.getProperty(LAST_KEY)) {
    props.setProperty(LAST_KEY, timeKey(new Date().toISOString()));
  }
  fetchMessages(new Date()); // fails here if Firestore access is missing

  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === "emailNewMessages")
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("emailNewMessages").timeBased().everyMinutes(CHECK_EVERY_MINUTES).create();

  MailApp.sendEmail({
    to: MAIL_TO,
    subject: "Folio kontakt forma: obavijesti su uključene",
    body: "Nove poruke s kontakt forme stizat će na ovu adresu."
  });
}

function emailNewMessages() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(0)) return; // previous run is still working

  try {
    const props = PropertiesService.getScriptProperties();
    const last = props.getProperty(LAST_KEY);
    if (!last) throw new Error("Run setup() first");

    const since = new Date(Date.parse(last.slice(0, 19) + "Z") - CLOCK_SLACK_MS);
    fetchMessages(since)
      .map(doc => ({key: timeKey(doc.createTime), fields: doc.fields}))
      .filter(m => m.key > last)
      .sort((a, b) => (a.key < b.key ? -1 : 1))
      .forEach(m => {
        sendMessage(m);
        // Saved after each email, so a failure resumes at the unsent message
        props.setProperty(LAST_KEY, m.key);
      });
  } finally {
    lock.releaseLock();
  }
}

function fetchMessages(since) {
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents:runQuery`;
  const response = UrlFetchApp.fetch(url, {
    method: "post",
    contentType: "application/json",
    headers: {
      Authorization: "Bearer " + ScriptApp.getOAuthToken(),
      "x-goog-user-project": PROJECT_ID
    },
    payload: JSON.stringify({
      structuredQuery: {
        from: [{collectionId: "contactMessages"}],
        where: {
          fieldFilter: {
            field: {fieldPath: "createdAt"},
            op: "GREATER_THAN",
            value: {timestampValue: since.toISOString()}
          }
        }
      }
    })
  });
  return JSON.parse(response.getContentText()).filter(r => r.document).map(r => r.document);
}

function sendMessage({key, fields}) {
  const value = name => fields[name].stringValue;
  const oneLine = name => value(name).replace(/\s+/g, " ");
  const sentAt = Utilities.formatDate(
    new Date(key.slice(0, 19) + "Z"), "Europe/Zagreb", "dd.MM.yyyy. HH:mm");
  MailApp.sendEmail({
    to: MAIL_TO,
    name: `${oneLine("name")} (Folio kontakt)`,
    replyTo: value("email"),
    subject: `${oneLine("name")} – nova poruka: ${oneLine("subject")}`,
    body: `Ime: ${value("name")}\nEmail: ${value("email")}\nPredmet: ${value("subject")}\nVrijeme: ${sentAt}\n\n${value("message")}\n`
  });
}

// Firestore varies the number of decimals; pad them so times compare correctly as text
function timeKey(time) {
  const [seconds, fraction = ""] = time.replace("Z", "").split(".");
  return seconds + "." + fraction.padEnd(9, "0");
}
