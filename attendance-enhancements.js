/* افزونه‌های ثبت زنگ، گزارش تصویری و آرشیو بازشونده
   این فایل باید بعد از app.js بارگذاری شود. داده‌ها را در IndexedDB موجود نگه می‌دارد. */
(() => {
  'use strict';

  const bellNames = ['اول', 'دوم', 'سوم'];
  const statusNames = ['حاضر', 'غایب', 'تأخیر', 'مرخصی'];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));

  // انتخاب واضح زنگ در ابتدای صفحه ثبت حضور و غیاب
  const attendancePage = document.getElementById('page-attendance');
  const tabs = document.getElementById('bellTabs');
  if (attendancePage && tabs && !document.getElementById('bellChoice')) {
    const choice = document.createElement('div');
    choice.id = 'bellChoice';
    choice.className = 'bell-choice panel';
    choice.innerHTML = `
      <div class="bell-choice-copy">
        <strong>ثبت حضور و غیاب کدام زنگ؟</strong>
        <span>زنگ موردنظر را انتخاب کن؛ اطلاعات هر زنگ جدا ذخیره می‌شود.</span>
      </div>
      <label for="bellSelect">انتخاب زنگ</label>
      <select id="bellSelect" aria-label="انتخاب زنگ برای ثبت حضور و غیاب">
        <option value="1">زنگ اول</option>
        <option value="2">زنگ دوم</option>
        <option value="3">زنگ سوم</option>
      </select>`;
    tabs.insertAdjacentElement('beforebegin', choice);
    const select = choice.querySelector('#bellSelect');
    select.value = String(state.bell || 1);
    select.addEventListener('change', () => {
      state.bell = Number(select.value);
      renderAttendance();
    });

    // تب‌های قدیمی با منطق قبلی باقی می‌مانند، اما کنترل اصلی انتخاب زنگ همین منو است.
    const originalRenderAttendance = renderAttendance;
    renderAttendance = function () {
      originalRenderAttendance();
      select.value = String(state.bell || 1);
    };
  }

  // دکمه جداگانه برای گزارش تصویری کل روز
  const shareBellButton = document.getElementById('shareBell');
  if (shareBellButton && !document.getElementById('shareDay')) {
    const dayButton = document.createElement('button');
    dayButton.type = 'button';
    dayButton.id = 'shareDay';
    dayButton.className = 'small-btn share-day-btn';
    dayButton.textContent = 'اشتراک تصویر کل روز (۳ زنگ)';
    shareBellButton.insertAdjacentElement('afterend', dayButton);
    dayButton.addEventListener('click', () => {
      shareReport({ type: 'گزارش کل روز', date: state.date });
    });
  }

  // ظاهر افزوده، مستقل از فایل styles.css
  const style = document.createElement('style');
  style.textContent = `
    #bellTabs{display:none!important}
    .bell-choice{display:flex;align-items:center;gap:12px;justify-content:space-between;margin:14px 0;padding:14px 16px}
    .bell-choice-copy{display:grid;gap:6px;min-width:0}
    .bell-choice-copy strong{font-size:13px;color:var(--text)}
    .bell-choice-copy span{font-size:10px;color:var(--muted)}
    .bell-choice label{font-size:11px;color:var(--muted);white-space:nowrap}
    #bellSelect{min-width:120px;font-weight:bold;border-color:var(--primary)}
    .share-day-btn{color:var(--primary);border-color:color-mix(in srgb,var(--primary) 35%,var(--line))}
    .archive-day-expand{padding:0;overflow:hidden}
    .archive-day-expand>summary{list-style:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:17px 19px;font-weight:bold}
    .archive-day-expand>summary::-webkit-details-marker{display:none}
    .archive-day-expand>summary:after{content:'＋';color:var(--primary);font-size:18px}
    .archive-day-expand[open]>summary:after{content:'−'}
    .archive-day-summary{display:grid;gap:5px}
    .archive-day-summary strong{font-size:13px}
    .archive-day-summary small{font-size:10px;color:var(--muted);font-weight:normal}
    .archive-day-content{padding:0 18px 17px}
    .archive-day-expand .archive-actions{margin:12px 0}
    .archive-bell-expand{border:1px solid var(--line);border-radius:11px;margin:9px 0;background:var(--surface2);overflow:hidden}
    .archive-bell-expand>summary{cursor:pointer;list-style:none;padding:12px 14px;display:flex;justify-content:space-between;gap:10px;font-size:12px;font-weight:bold}
    .archive-bell-expand>summary::-webkit-details-marker{display:none}
    .archive-bell-expand>summary:after{content:'⌄';color:var(--primary)}
    .archive-bell-content{padding:0 13px 13px}
    .archive-status-block{padding:9px 0;border-top:1px solid var(--line)}
    .archive-status-block strong{font-size:11px}
    .archive-status-block p{margin:5px 0 0;color:var(--muted);font-size:10px;line-height:2;overflow-wrap:anywhere}
    .archive-bell-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
    .archive-bell-actions button{background:var(--surface);border:1px solid var(--line);color:var(--primary);border-radius:8px;padding:8px 10px;font-size:10px}
    @media(max-width:700px){
      .bell-choice{display:grid;grid-template-columns:1fr auto;gap:9px}
      .bell-choice-copy{grid-column:1/-1}
      .bell-choice label{grid-column:1}
      #bellSelect{grid-column:2;grid-row:2}
      .archive-day-expand>summary{padding:14px}
      .archive-day-content{padding:0 12px 12px}
      .share-day-btn{width:100%}
    }`;
  document.head.appendChild(style);

  // گزارش تصویری؛ در گزارش روزانه، هر سه زنگ جداگانه درج می‌شوند.
  canvasReport = async function (options) {
    const date = options.date || state.date;
    const bells = options.bell ? [Number(options.bell)] : [1, 2, 3];
    const sections = bells.map(bell => {
      const rec = state.records[`${date}|${bell}`] || { entries: {} };
      const groups = statusNames.map(status => ({
        status,
        names: state.students.filter(student =>
          (rec.entries?.[student.id]?.status || 'حاضر') === status
        ).map(student => student.name)
      }));
      return { bell, groups };
    });

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const width = 1200, pad = 70, usable = width - pad * 2;
    const prepared = [];
    const lineHeight = 42;

    ctx.direction = 'rtl';
    for (const section of sections) {
      prepared.push({ kind: 'heading', text: `زنگ ${bellNames[section.bell - 1]}` });
      for (const group of section.groups) {
        const content = group.names.length ? group.names.join('، ') : 'موردی ثبت نشده است';
        const text = `${group.status} (${group.names.length}): ${content}`;
        ctx.font = '26px Tahoma';
        const words = text.split(/\s+/);
        let line = '';
        const wrapped = [];
        for (const word of words) {
          const candidate = line ? `${line} ${word}` : word;
          if (line && ctx.measureText(candidate).width > usable) {
            wrapped.push(line);
            line = word;
          } else {
            line = candidate;
          }
        }
        if (line) wrapped.push(line);
        wrapped.forEach((value, index) => prepared.push({
          kind: 'body', text: value, first: index === 0, status: group.status
        }));
      }
      prepared.push({ kind: 'space', text: '' });
    }

    const top = 250, bottom = 95;
    canvas.width = width;
    canvas.height = top + prepared.reduce((sum, item) =>
      sum + (item.kind === 'heading' ? 58 : item.kind === 'space' ? 18 : lineHeight), 0) + bottom;

    // پس‌زمینه و سربرگ
    ctx.fillStyle = '#f4f6fb';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#263d91';
    ctx.fillRect(0, 0, width, 205);
    ctx.textAlign = 'right';
    ctx.direction = 'rtl';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 43px Tahoma';
    ctx.fillText('گزارش حضور و غیاب', width - pad, 70);
    ctx.font = 'bold 27px Tahoma';
    const title = options.bell
      ? `گزارش زنگ ${bellNames[Number(options.bell) - 1]}`
      : 'گزارش کامل روز · هر سه زنگ';
    ctx.fillText(title, width - pad, 119);
    ctx.font = '22px Tahoma';
    ctx.fillText('دبیرستان امامت · کلاس ۷۰۱', width - pad, 164);
    ctx.textAlign = 'left';
    ctx.fillText(`تاریخ: ${jalali(date)}`, pad, 164);

    let y = top;
    for (const item of prepared) {
      if (item.kind === 'space') { y += 18; continue; }
      if (item.kind === 'heading') {
        ctx.fillStyle = '#e7ecff';
        ctx.fillRect(pad - 12, y - 34, usable + 24, 48);
        ctx.fillStyle = '#263d91';
        ctx.font = 'bold 29px Tahoma';
        ctx.textAlign = 'right';
        ctx.fillText(item.text, width - pad, y);
        y += 58;
        continue;
      }
      ctx.font = '24px Tahoma';
      ctx.textAlign = 'right';
      ctx.fillStyle = item.first ? ({
        'حاضر': '#12865f', 'غایب': '#c33d50',
        'تأخیر': '#b7791f', 'مرخصی': '#5867b8'
      }[item.status]) : '#334155';
      ctx.fillText(item.text, width - pad, y, usable);
      y += lineHeight;
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#778196';
    ctx.font = '18px Tahoma';
    ctx.fillText('گزارش ساخته‌شده در سامانه حضور و غیاب کلاس ۷۰۱', width / 2, canvas.height - 42);

    return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  };

  shareReport = async function (options) {
    try {
      const blob = await canvasReport(options);
      if (!blob) throw new Error('ساخت تصویر ناموفق بود');
      const bellPart = options.bell ? `-bell-${options.bell}` : '-full-day';
      const file = new File([blob], `attendance-${options.date || state.date}${bellPart}.png`, {
        type: 'image/png'
      });
      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: 'گزارش حضور و غیاب',
            text: `دبیرستان امامت · کلاس ۷۰۱ · ${jalali(options.date || state.date)}`
          });
          return;
        } catch (error) {
          if (error?.name === 'AbortError') return;
        }
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      toast('تصویر گزارش دانلود شد؛ می‌توانی آن را در پیام‌رسان به اشتراک بگذاری.');
    } catch (error) {
      console.error(error);
      toast('ساخت تصویر گزارش با خطا روبه‌رو شد.');
    }
  };

  shareBell = function () {
    shareReport({
      type: `گزارش زنگ ${bellNames[state.bell - 1]}`,
      date: state.date,
      bell: state.bell
    });
  };

  // آرشیو: هر تاریخ باز می‌شود و سه بخش مستقل برای زنگ‌ها دارد.
  renderArchive = function () {
    const query = document.getElementById('archiveSearch').value.trim();
    const dates = completeDates().filter(date =>
      jalali(date).includes(query) || date.includes(query)
    );

    const bellDetails = (date, bell) => {
      const rec = state.records[`${date}|${bell}`] || { entries: {} };
      const counts = countEntries(rec);
      const blocks = statusNames.map(status => {
        const names = state.students
          .filter(student => (rec.entries?.[student.id]?.status || 'حاضر') === status)
          .map(student => esc(student.name));
        return `<div class="archive-status-block">
          <strong>${status} · ${counts[status]}</strong>
          <p>${names.length ? names.join('، ') : 'موردی ثبت نشده است.'}</p>
        </div>`;
      }).join('');
      return `<details class="archive-bell-expand">
        <summary><span>زنگ ${bellNames[bell - 1]}</span>
          <span>حاضر ${counts['حاضر']} · غایب ${counts['غایب']} · تأخیر ${counts['تأخیر']}</span>
        </summary>
        <div class="archive-bell-content">
          ${blocks}
          <div class="archive-bell-actions">
            <button type="button" data-archive-open="${date}" data-archive-bell="${bell}">مشاهده / ویرایش این زنگ</button>
            <button type="button" data-archive-share="${date}" data-archive-bell="${bell}">اشتراک تصویر این زنگ</button>
          </div>
        </div>
      </details>`;
    };

    document.getElementById('archiveList').innerHTML = dates.map(date => {
      const counts = dailyCounts(date);
      return `<details class="panel archive-day-expand">
        <summary>
          <span class="archive-day-summary">
            <strong>${jalali(date)}</strong>
            <small>توضیحات و جزئیات · حاضر ${counts['حاضر']} · غایب ${counts['غایب']} · تأخیر ${counts['تأخیر']}</small>
          </span>
          <span class="status-chip done">هر ۳ زنگ تکمیل شده</span>
        </summary>
        <div class="archive-day-content">
          <div class="archive-actions">
            <button type="button" data-archive-share-day="${date}">اشتراک تصویر کل روز</button>
          </div>
          ${[1, 2, 3].map(bell => bellDetails(date, bell)).join('')}
        </div>
      </details>`;
    }).join('') || '<div class="panel empty">روز تکمیل‌شده‌ای در آرشیو نیست.</div>';
  };

  // اتصال کنترل‌های آرشیو
  document.addEventListener('click', event => {
    const open = event.target.closest('[data-archive-open]');
    if (open) {
      state.date = open.dataset.archiveOpen;
      state.bell = Number(open.dataset.archiveBell);
      showPage('attendance');
      return;
    }
    const shareBellAction = event.target.closest('[data-archive-share]');
    if (shareBellAction) {
      shareReport({
        type: `گزارش زنگ ${bellNames[Number(shareBellAction.dataset.archiveBell) - 1]}`,
        date: shareBellAction.dataset.archiveShare,
        bell: Number(shareBellAction.dataset.archiveBell)
      });
      return;
    }
    const shareDayAction = event.target.closest('[data-archive-share-day]');
    if (shareDayAction) {
      shareReport({ type: 'گزارش کل روز', date: shareDayAction.dataset.archiveShareDay });
    }
  });
})();
