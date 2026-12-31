import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isInstruction } from '@/lib/server/hub/freeshow/notes';

test('what a bracket tells the band', () => {
  for (const note of [
    'beim letzten Mal', 'letztes Mal', 'beim 2. Mal', '3x beim letzten Mal', 'zweimal', '2 mal', 'last time',
    'Wiederholung nach Vers 2', 'Wiederholung am Ende', 'WIEDERHOLEN beim 2.x', 'Wdh.', 'Chorus wdh.', 'Repeat Chorus',
    'nach Vers 2', 'NACH DER BRIDGE', 'vor dem Refrain', 'back to Chorus', 'To Chorus', 'zum Schluss', 'Zu Vers 3 / Schluss',
    'z. Ch.', 'z. Vs.', 'z. V.2,3 / Schl.', 'z. Instr. / z. Schl.', 'z Bridge', 'z. Tag', 'Zu Refrain 1a (2x)',
    '1st Ending', '2nd Ending', '1.', '1.-3.', 'Akkorde Chorus', 'Turnaround/Instrumental', 'so wie Vorspiel',
    'letzter Chorus 2x', 'Pause', 'langsamer', 'a capella', '1x a cappella', 'nur Klavier', 'Tag', 'Vers 2', 'Refrain 1a',
  ]) assert.ok(isInstruction(note), note);
});

test('what can be sung in brackets', () => {
  for (const echo of [
    'Halleluja', 'Alle', 'alle Tage', 'Tage', 'jeden Tag', 'vor dem Tag', 'nach dem Tag', 'zum Tagesanbruch', 'nach Hause',
    'vor dir', 'zu dir', 'zu verstehen', 'zum Vater', 'to you', 'back to you', 'beim Vater', 'letzte Nacht', 'am Ende',
    'zwei oder drei', 'Akkordeon', 'Chor der Engel', 'wiederholen wir', 'ohne dich', 'last days', 'Brücken',
  ]) assert.ok(!isInstruction(echo), echo);
});
