// Schedule of an agenda for SongBeamer (Schedule.col).

const colString = (s) => `'${String(s).replace(/'/g, "''")}'`;

export function scheduleCol(agenda) {
  const lines = ['object AblaufPlanItems: TAblaufPlanItems', '  items = <'];
  for (const item of agenda.items) {
    lines.push('    item');
    lines.push(`      Caption = ${colString(item.title)}`);
    if (item.type === 'song' && item.song) {
      lines.push('      Color = clBlue');
      lines.push(`      FileName = ${colString(`${item.song.title}.sng`)}`);
    } else {
      lines.push(item.type === 'header' ? '      Color = clMaroon' : '      Color = clBlack');
    }
    lines.push('    end');
  }
  lines[lines.length - 1] += '>';
  lines.push('end', '');
  return lines.join('\r\n');
}
