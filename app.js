(() => {
  const itemsEl = document.getElementById('items');
  const totalEl = document.getElementById('total');
  const addBtn = document.getElementById('addRow');
  const dateEl = document.getElementById('docDate');
  const pdfBtn = document.getElementById('pdfBtn');
  const pngBtn = document.getElementById('pngBtn');
  const waBtn = document.getElementById('waBtn');
  const sheetEl = document.querySelector('.sheet');

  const money = new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  const formatTRY = value => '₺' + money.format(value);

  // "₺3.000,00", "3000,50", "3.000" gibi yazımları sayıya çevirir.
  function parseAmount(raw) {
    let text = String(raw).replace(/[^\d.,-]/g, '').trim();
    if (!text) return 0;

    if (text.includes(',')) {
      text = text.replace(/\./g, '').replace(',', '.');
    } else {
      const parts = text.split('.');
      const isDecimalDot = parts.length === 2 && parts[1].length > 0 && parts[1].length <= 2;
      if (!isDecimalDot) text = text.replace(/\./g, '');
    }

    const value = parseFloat(text);
    return Number.isFinite(value) ? value : 0;
  }

  const priceInputs = () => Array.from(itemsEl.querySelectorAll('.item-price'));

  function refresh() {
    const sum = priceInputs().reduce((acc, input) => acc + parseAmount(input.value), 0);
    totalEl.textContent = formatTRY(sum);

    const multiple = priceInputs().length > 1;
    itemsEl.querySelectorAll('.item-remove').forEach(btn => {
      btn.hidden = !multiple;
    });
  }

  function formatField(input) {
    const value = parseAmount(input.value);
    input.value = formatTRY(value);
  }

  // Müşteri adından dosya adı üretir: "Ahmet Yasir Kırat" -> "ahmet-yasir-kirat"
  function fileBaseName() {
    const raw = (document.getElementById('customerName').textContent || '').trim();
    const map = {
      'ı': 'i', 'İ': 'i', 'ş': 's', 'Ş': 's', 'ğ': 'g', 'Ğ': 'g',
      'ü': 'u', 'Ü': 'u', 'ö': 'o', 'Ö': 'o', 'ç': 'c', 'Ç': 'c'
    };
    const text = raw
      .replace(/[ıİşŞğĞüÜöÖçÇ]/g, ch => map[ch])
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return text || 'hesap-ozeti';
  }

  // Düzenleme sırasında ham sayı, bitince para biçimi gösterilir.
  itemsEl.addEventListener('focusin', event => {
    const input = event.target.closest('.item-price');
    if (!input) return;
    const value = parseAmount(input.value);
    input.value = value === 0 ? '' : String(value).replace('.', ',');
    input.select();
  });

  itemsEl.addEventListener('focusout', event => {
    const input = event.target.closest('.item-price');
    if (!input) return;
    formatField(input);
    refresh();
  });

  itemsEl.addEventListener('input', event => {
    if (event.target.closest('.item-price')) refresh();
  });

  addBtn.addEventListener('click', () => {
    const row = itemsEl.firstElementChild.cloneNode(true);
    row.querySelector('.item-label').textContent = 'Muhasebe Bedeli';
    row.querySelector('.item-price').value = '';
    itemsEl.appendChild(row);
    refresh();
    row.querySelector('.item-price').focus();
  });

  itemsEl.addEventListener('click', event => {
    const btn = event.target.closest('.item-remove');
    if (!btn) return;
    if (priceInputs().length <= 1) return;
    btn.closest('.item').remove();
    refresh();
  });

  // Satır başlığında ve müşteri adında Enter yeni satır açmasın.
  document.addEventListener('keydown', event => {
    if (event.key === 'Enter' && event.target.isContentEditable) {
      event.preventDefault();
      event.target.blur();
    }
  });

  // Tarih: bugünün tarihi standart biçimde, düzenlenebilir.
  function todayTR() {
    const now = new Date();
    const day = String(now.getDate()).padStart(2, '0');
    const month = String(now.getMonth() + 1).padStart(2, '0');
    return `${day}.${month}.${now.getFullYear()}`;
  }

  function normalizeDate() {
    const digits = dateEl.value.replace(/\D/g, '');
    if (digits.length === 8) {
      dateEl.value = `${digits.slice(0, 2)}.${digits.slice(2, 4)}.${digits.slice(4)}`;
    } else if (!dateEl.value.trim()) {
      dateEl.value = todayTR();
    }
  }

  dateEl.value = todayTR();
  dateEl.addEventListener('blur', normalizeDate);

  // ---------- PNG / PDF dışa aktarma ----------

  function setBusy(busy) {
    pdfBtn.disabled = busy;
    pngBtn.disabled = busy;
    waBtn.disabled = busy;
  }

  function capture() {
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }

    return html2canvas(sheetEl, {
      backgroundColor: '#ffffff',
      scale: Math.max(2, window.devicePixelRatio || 1),
      onclone: doc => {
        doc.querySelectorAll('.add-row, .item-remove').forEach(el => el.remove());
        const clonedSheet = doc.querySelector('.sheet');
        if (clonedSheet) clonedSheet.style.boxShadow = 'none';
      }
    });
  }

  function saveBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  pngBtn.addEventListener('click', async () => {
    setBusy(true);
    try {
      const canvas = await capture();
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('görüntü oluşturulamadı');
      saveBlob(blob, fileBaseName() + '.png');
    } catch (error) {
      console.error(error);
      alert('PNG oluşturulamadı: ' + error.message);
    } finally {
      setBusy(false);
    }
  });

  pdfBtn.addEventListener('click', async () => {
    setBusy(true);
    try {
      const canvas = await capture();
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

      const pageWidth = 210;
      const pageHeight = 297;
      const margin = 15;
      const maxWidth = pageWidth - margin * 2;
      const maxHeight = pageHeight - margin * 2;

      let width = maxWidth;
      let height = canvas.height * (width / canvas.width);
      if (height > maxHeight) {
        height = maxHeight;
        width = canvas.width * (height / canvas.height);
      }

      pdf.addImage(
        canvas.toDataURL('image/jpeg', 0.95),
        'JPEG',
        (pageWidth - width) / 2,
        margin,
        width,
        height
      );
      pdf.save(fileBaseName() + '.pdf');
    } catch (error) {
      console.error(error);
      alert('PDF oluşturulamadı: ' + error.message);
    } finally {
      setBusy(false);
    }
  });

  // ---------- WhatsApp ile paylaşma ----------

  function receiptText() {
    const customer = document.getElementById('customerName').textContent.trim() || 'Müşteri';
    const lines = Array.from(itemsEl.querySelectorAll('.item')).map(row => {
      const label = row.querySelector('.item-label').textContent.trim();
      const amount = formatTRY(parseAmount(row.querySelector('.item-price').value));
      return `${label}: ${amount}`;
    });
    return [`Sayın ${customer}`, ...lines, `TOPLAM MİKTAR: ${totalEl.textContent}`].join('\n');
  }

  function canShareReceiptImage() {
    try {
      const probe = new File([new Blob(['x'], { type: 'image/png' })], 'hesap-ozeti.png', {
        type: 'image/png'
      });
      return Boolean(navigator.share && navigator.canShare && navigator.canShare({ files: [probe] }));
    } catch (error) {
      return false;
    }
  }

  let hintTimer = 0;

  function showHint(message) {
    const hint = document.getElementById('waHint');
    if (!hint) return;
    hint.textContent = message;
    hint.hidden = false;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => {
      hint.hidden = true;
    }, 8000);
  }

  waBtn.addEventListener('click', () => {
    const text = receiptText();
    const shareFiles = canShareReceiptImage();
    let whatsappTab = null;

    // Web Share yoksa WhatsApp kullanıcı tıklaması içinde hemen açılır;
    // makbuz görseli hemen ardından indirilir ki sohbete eklenebilsin.
    if (!shareFiles) {
      whatsappTab = window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
    }

    (async () => {
      setBusy(true);
      try {
        const canvas = await capture();
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        if (!blob) throw new Error('görüntü oluşturulamadı');

        if (shareFiles) {
          const file = new File([blob], fileBaseName() + '.png', { type: 'image/png' });
          await navigator.share({ files: [file], text, title: 'Hesap Özeti' });
          return;
        }

        saveBlob(blob, fileBaseName() + '.png');
        showHint('Makbuz görseli indirildi — WhatsApp’ta sohbete ekleyin.');

        if (!whatsappTab || whatsappTab.closed) {
          window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
        }
      } catch (error) {
        if (error && error.name === 'AbortError') return;
        console.error(error);
        alert('WhatsApp ile paylaşılamadı: ' + error.message);
      } finally {
        setBusy(false);
      }
    })();
  });

  priceInputs().forEach(formatField);
  refresh();
})();
