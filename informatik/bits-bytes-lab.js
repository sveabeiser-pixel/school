(function () {
  'use strict';
  const digits = '0123456789ABCDEF';
  const bases = [2, 4, 8, 10, 16];
  const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const gcd = (a,b) => b ? gcd(b,a%b) : a;
  function parse(value, base) {
    if (!bases.includes(base)) throw new Error('Wähle die Basis 2, 4, 8, 10 oder 16.');
    const raw = String(value).trim().toUpperCase().replace('.', ',');
    if (!/^[0-9A-F]+(?:,[0-9A-F]+)?$/.test(raw)) throw new Error('Gib eine nichtnegative Zahl mit höchstens einem Komma ein, ohne Basiszusatz oder Leerzeichen.');
    const [whole, fraction=''] = raw.split(',');
    if (whole.length > 32 || fraction.length > 20) throw new Error('Nutze höchstens 32 Stellen vor und 20 Stellen nach dem Komma.');
    let numerator = 0n;
    for (const char of whole + fraction) {
      const d = digits.indexOf(char);
      if (d >= base) throw new Error(`Die Ziffer ${char} ist in Basis ${base} nicht erlaubt.`);
      numerator = numerator * BigInt(base) + BigInt(d);
    }
    const denominator = BigInt(base) ** BigInt(fraction.length);
    const divisor = gcd(numerator,denominator);
    return {n:numerator/divisor,d:denominator/divisor};
  }
  function format(rational, base, limit=24) {
    const {n,d} = rational;
    const whole = (n/d).toString(base).toUpperCase();
    let rest = n%d, tail = '', repeat = -1;
    const seen = new Map();
    while (rest && tail.length < limit) {
      if (seen.has(rest)) {repeat = seen.get(rest);break;}
      seen.set(rest,tail.length);
      rest *= BigInt(base);
      tail += digits[Number(rest/d)];
      rest %= d;
    }
    // Detect a cycle also when its last digit is exactly at the display limit.
    if (rest && repeat < 0 && seen.has(rest)) repeat = seen.get(rest);
    const exact = rest === 0n || repeat >= 0;
    if (repeat >= 0) tail = tail.slice(0,repeat) + '(' + tail.slice(repeat) + ')';
    return {text:whole+(tail ? ','+tail : '')+(!exact?'…':''),exact};
  }
  function signed(bits) {
    if (!/^[01]{4}$|^[01]{8}$|^[01]{16}$/.test(bits)) throw new Error('Gib genau 4, 8 oder 16 Bits ein.');
    const unsigned = parseInt(bits,2);
    return {unsigned,signed:bits[0]==='1' ? unsigned-2**bits.length : unsigned};
  }
  function floatInfo(value, size) {
    const buffer = new ArrayBuffer(size/8), view = new DataView(buffer);
    if (size === 32) view.setFloat32(0,value,false); else view.setFloat64(0,value,false);
    const bytes = [...new Uint8Array(buffer)];
    const bits = bytes.map(x=>x.toString(2).padStart(8,'0')).join('');
    const expWidth = size===32 ? 8:11;
    const stored = size===32 ? view.getFloat32(0,false):view.getFloat64(0,false);
    return {stored,bits,hex:bytes.map(x=>x.toString(16).toUpperCase().padStart(2,'0')).join(''),sign:bits[0],exponent:bits.slice(1,1+expWidth),fraction:bits.slice(1+expWidth)};
  }
  function charInfo(text) {
    return Array.from(text).map(char=>({char,point:char.codePointAt(0),bytes:Array.from(new TextEncoder().encode(char))}));
  }
  window.BitsBytes = Object.freeze({parse,format,signed,floatInfo,charInfo});
  const $ = id => document.getElementById(id);
  const table = (head,rows) => '<div class="bb-table" tabindex="0" role="region" aria-label="Experimentergebnis"><table><thead><tr>'+head.map(c=>'<th scope="col">'+escape(c)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+escape(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  function protect(output, action) {
    try {action();} catch (error) {output.innerHTML='<p class="bb-error">'+escape(error.message)+'</p>';}
  }
  function mount() {
    if (!$('bb-byte')) return;
    let byte = 65;
    function renderByte() {
      $('bb-byte').innerHTML = Array.from({length:8},(_,i)=>{
        const weight=2**(7-i), on=Boolean(byte&weight);
        return `<button type="button" class="bb-bit" data-weight="${weight}" aria-label="Bit mit Stellenwert ${weight}" aria-pressed="${on}">${on?1:0}<small>${weight}</small></button>`;
      }).join('');
      $('bb-byte-output').textContent = `Ohne Vorzeichen: ${byte}₁₀ · Hex: ${byte.toString(16).toUpperCase().padStart(2,'0')}₁₆ · 8 Bit = 1 Byte · 256 mögliche Muster`;
    }
    $('bb-byte').addEventListener('click',event=>{
      const button=event.target.closest('button[data-weight]'); if(!button) return;
      const weight=button.dataset.weight; byte ^= Number(weight); renderByte();
      $('bb-byte').querySelector(`[data-weight="${weight}"]`).focus();
    });
    renderByte();
    $('bb-convert-form').addEventListener('submit', event=>{
      event.preventDefault(); convert();
    });
    function convert() {protect($('bb-convert-output'),()=>{
      const base=Number($('bb-from').value), raw=$('bb-number').value;
      const rational=parse(raw,base);
      const rows=bases.map(target=>{const f=format(rational,target);return [target,f.exact?'=':'≈',f.text];});
      let html=table(['Basis','Beziehung zum Eingabewert','Darstellung'],rows);
      html+='<p>Klammern markieren eine sich endlos wiederholende Periode. „…“ bedeutet: nach 24 Nachkommastellen abgeschnitten. Nur solche abgeschnittenen Darstellungen sind Näherungen. Der Eingabewert wird als exakter Bruch '+escape(rational.n)+'/'+escape(rational.d)+' verarbeitet.</p>';
      const target=Number($('bb-to').value), b=BigInt(target);
      let integer=rational.n/rational.d, rest=rational.n%rational.d;
      const div=[], mult=[];
      do {div.push([`${integer} : ${target}`,String(integer/b),digits[Number(integer%b)]]);integer/=b;} while(integer);
      for(let step=1;rest && step<=12;step++) {
        const old=rest, product=rest*b, digit=product/rational.d; rest=product%rational.d;
        mult.push([String(step),`${old}/${rational.d} × ${target}`,digits[Number(digit)],`${rest}/${rational.d}`]);
      }
      html+='<h4>Rechenweg zur Basis '+target+'</h4><p>Ganzzahlteil: Reste von unten nach oben lesen.</p>'+table(['Division','Quotient','Rest als Ziffer'],div);
      if(mult.length) html+='<p>Nachkommaanteil: Ziffern von oben nach unten lesen. Hier siehst du höchstens zwölf Schritte.</p>'+table(['Schritt','Multiplikation','Ziffer','Neuer Rest'],mult);
      $('bb-convert-output').innerHTML=html;
    });}
    convert();
    function renderSigned(){protect($('bb-signed-output'),()=>{
      const bits=$('bb-pattern').value.trim(), values=signed(bits);
      const n=bits.length, lower=-(2**(n-1)), upper=2**(n-1)-1;
      const terms=[...bits].map((x,i)=>Number(x)*(i===0?lower:2**(n-1-i)));
      $('bb-signed-output').innerHTML=table(['Bitbreite','unsigned','Zweierkomplement','Hex'],[[n,values.unsigned,values.signed,values.unsigned.toString(16).toUpperCase().padStart(n/4,'0')]])+'<p>Gewichtete Summe: '+escape(terms.join(' + '))+' = '+values.signed+'. Bereich: '+lower+' bis '+upper+'.</p>';
    });}
    $('bb-signed-form').addEventListener('submit',event=>{event.preventDefault();renderSigned();});
    $('bb-encode-form').addEventListener('submit',event=>{
      event.preventDefault();protect($('bb-signed-output'),()=>{
        const raw=$('bb-negative').value.trim(), n=Number($('bb-width').value);
        if(!/^-?\d+$/.test(raw)) throw new Error('Gib eine ganze Dezimalzahl ein.');
        const value=Number(raw), min=-(2**(n-1)),max=2**(n-1)-1;
        if(!Number.isInteger(value)||value<min||value>max) throw new Error(`Bei ${n} Bit sind nur Werte von ${min} bis ${max} möglich.`);
        $('bb-pattern').value=(value<0?2**n+value:value).toString(2).padStart(n,'0');renderSigned();
      });
    });
    renderSigned();
    function renderFloat(){protect($('bb-float-output'),()=>{
      const raw=$('bb-float-number').value.trim().replace(',','.');
      if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw)) throw new Error('Gib eine Dezimalzahl ein, zum Beispiel 0,1 oder 1e20.');
      const value=Number(raw);if(!Number.isFinite(value)) throw new Error('Die Eingabe muss als binary64 endlich darstellbar sein.');
      const results=[floatInfo(value,32),floatInfo(value,64)];
      $('bb-float-output').innerHTML=results.map((r,i)=>{
        const width=i?64:32, exp=parseInt(r.exponent,2), max=i?2047:255;
        const kind=exp===max?'Unendlich (Überlauf)':exp===0?(r.fraction.includes('1')?'Subnormaler Wert':'Null'):'Normalisierter Wert';
        return `<h4>${i?'double / binary64':'float / binary32'}</h4><div class="bb-float-bits"><span><b>Vorzeichen</b>${r.sign}</span><span><b>Exponent</b>${r.exponent}</span><span><b>Nachkommabits</b>${r.fraction}</span></div><p>Gespeichert (mit ${i?17:9} signifikanten Dezimalziffern angezeigt): <strong>${Number.isFinite(r.stored)?r.stored.toPrecision(i?17:9):'∞'}</strong><br>Hex-Bitmuster: <code>0x${r.hex}</code> · ${width} Bit · ${kind}</p>`;
      }).join('')+'<p>Das Experiment vergleicht IEEE-754 binary32 und binary64. Auf dem Uno R3 ist double wie float nur 32 Bit groß. Die Eingabe wird zunächst vom Browser in binary64 eingelesen; die Dezimalausgabe oben ist eine gerundete Anzeige des gespeicherten Werts.</p>';
    });}
    $('bb-float-form').addEventListener('submit',event=>{event.preventDefault();renderFloat();});
    document.querySelectorAll('[data-bb-float]').forEach(button=>button.addEventListener('click',()=>{$('bb-float-number').value=button.dataset.bbFloat;renderFloat();}));
    renderFloat();
    function renderChars(){protect($('bb-char-output'),()=>{
      const text=$('bb-char-text').value;
      if(!text || Array.from(text).length>16) throw new Error('Gib 1 bis 16 Unicode-Codepunkte ein.');
      $('bb-char-output').innerHTML=table(['Zeichen','Codepunkt (dezimal)','Codepunkt (hex)','UTF-8-Bytes (hex)','UTF-8-Bits','Byte'],charInfo(text).map(r=>[
        r.char===' '?'␠ (Leerzeichen)':r.char,r.point,'U+'+r.point.toString(16).toUpperCase().padStart(4,'0'),r.bytes.map(b=>b.toString(16).toUpperCase().padStart(2,'0')).join(' '),r.bytes.map(b=>b.toString(2).padStart(8,'0')).join(' '),r.bytes.length
      ]))+'<p>Jede Zeile zeigt einen Codepunkt. Ein sichtbares Zeichen kann mehrere Codepunkte umfassen. Codepunkt und UTF-8-Bytes sind verschiedene Angaben; bei ASCII (U+0000 bis U+007F) stimmen Codewert und einzelnes Byte überein.</p>';
    });}
    $('bb-char-form').addEventListener('submit',event=>{event.preventDefault();renderChars();});renderChars();
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',mount,{once:true}); else mount();
})();
