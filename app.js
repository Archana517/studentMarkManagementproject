const API = '/api/v1/marks',
    $ = x => document.getElementById(x);

let all = [], view = [], page = 1;
const size = 5;

function msg(t, bad = false) {
    $('msg').textContent = t;
    $('msg').className = 'alert ' + (bad ? 'alert-danger' : 'alert-success');
    $('msg').classList.remove('d-none');
}

function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[c]));
}

async function api(url, opt = {}) {
    let r = await fetch(url, {
        headers: { 'Content-Type': 'application/json' },
        ...opt
    }),
        d = r.status === 204 ? null : await r.json().catch(() => null);

    if (!r.ok)
        throw Error(d?.message || Object.values(d?.errors || {}).join(', ') || 'Request failed');

    return d;
}

async function load() {
    try {
        all = await api(API);
        view = [...all];
        page = 1;
        render();
        msg('Student records loaded.');
    } catch (e) {
        msg(e.message, true);
        $('rows').innerHTML = `<tr><td colspan="8">${esc(e.message)}</td></tr>`;
    }
}

function render() {
    let pages = Math.max(1, Math.ceil(view.length / size));
    page = Math.min(page, pages);

    let start = (page - 1) * size,
        items = view.slice(start, start + size);

    $('rows').innerHTML = items.length
        ? items.map(x => `
            <tr>
                <td><input class="sel" type="checkbox" value="${x.studentId}"></td>
                <td>${x.studentId}</td>
                <td>${esc(x.studentName)}</td>
                <td>${esc(x.subject)}</td>
                <td><b>${x.marks}</b></td>
                <td>
                    <span class="result ${String(x.result || "").toLowerCase().replaceAll(" ", "-")}">
                        ${esc(x.result || "")}
                    </span>
                </td>
                <td>${esc(x.examDate)}</td>
                <td class="actions">
                    <button class="icon edit" data-edit="${x.studentId}" title="Edit">✎</button>
                    <button class="icon del" data-del="${x.studentId}" title="Delete">▣</button>
                </td>
            </tr>
        `).join('')
        : '<tr><td colspan="8" class="empty">No student records found</td></tr>';

    $('count').textContent =
        `Showing ${items.length ? start + 1 : 0}-${start + items.length} of ${view.length} entries`;

    $('pg').textContent = `${page}/${pages}`;
    $('prev').disabled = page === 1;
    $('next').disabled = page === pages;
    $('all').checked = false;
}

function modal(x) {
    $('form').reset();
    $('id').value = x?.studentId || '';
    $('name').value = x?.studentName || '';
    $('subjectName').value = x?.subject || '';
    $('marks').value = x?.marks ?? '';
    $('date').value = x?.examDate || '';
    $('formtitle').textContent = x ? 'Edit Student Mark' : 'Add New Student';
    $('shade').classList.remove('hide');
}

function close() {
    $('shade').classList.add('hide');
}

$('add').onclick = () => modal();
$('x').onclick = close;
$('cancel').onclick = close;

$('form').onsubmit = async e => {

    e.preventDefault();

    const name = $('name').value.trim(),
        subject = $('subjectName').value.trim();

    const rawMarks = $('marks').value,
        marks = Number(rawMarks),
        examDate = $('date').value;

    if (name.length < 2 || name.length > 100)
        return msg('Student name must contain 2-100 characters.', true);

    if (!/^[A-Za-z ]+$/.test(name))
        return msg('Student name may contain letters and spaces only.', true);

    if (subject.length < 2 || subject.length > 50)
        return msg('Subject must contain 2-50 characters.', true);

    if (rawMarks === '' || !Number.isInteger(marks) || marks < 0 || marks > 100)
        return msg('Marks must be a whole number between 0 and 100.', true);

    if (!examDate || Number.isNaN(Date.parse(examDate)))
        return msg('Please select a valid exam date.', true);

    let id = $('id').value,
        p = {
            studentName: name,
            subject: subject,
            marks: marks,
            examDate: examDate
        };

    try {
        await api(id ? API + '/' + id : API, {
            method: id ? 'PUT' : 'POST',
            body: JSON.stringify(p)
        });

        close();
        await load();
        msg(id ? 'Student updated.' : 'Student added.');

    } catch (e) {
        msg(e.message, true);
    }
};

$('rows').onclick = async e => {

    let a = e.target.closest('[data-edit]'),
        d = e.target.closest('[data-del]');

    try {
        if (a)
            modal(await api(API + '/' + a.dataset.edit));

        if (d && confirm('Delete this student record?')) {
            await api(API + '/' + d.dataset.del, { method: 'DELETE' });
            await load();
            msg('Record deleted.');
        }

    } catch (x) {
        msg(x.message, true);
    }
};

$('all').onchange = e =>
    document.querySelectorAll('.sel').forEach(x => x.checked = e.target.checked);

$('bulk').onclick = async () => {

    let ids = [...document.querySelectorAll('.sel:checked')].map(x => +x.value);

    if (!ids.length)
        return msg('Select at least one student.', true);

    if (!confirm('Delete selected records?'))
        return;

    try {
        await api(API, {
            method: 'DELETE',
            body: JSON.stringify({ ids })
        });

        await load();
        msg('Selected records deleted.');

    } catch (e) {
        msg(e.message, true);
    }
};

$('search').onclick = () => {

    let q = $('q').value.trim().toLowerCase();

    view = all.filter(x =>
        x.studentName.toLowerCase().includes(q) ||
        x.subject.toLowerCase().includes(q)
    );

    page = 1;
    render();
};

$('clear').onclick = () => {

    $('q').value = '';
    $('min').value = '';
    $('sub').value = '';

    view = [...all];
    page = 1;
    render();

    msg('Filters cleared.');
};

$('threshold').onclick = async () => {

    let n = $('min').value;

    if (n === '' || n < 0 || n > 100)
        return msg('Enter minimum marks from 0 to 100.', true);

    try {
        view = await api(API + '/reports/threshold?minMarks=' + n);
        page = 1;
        render();
        msg('Threshold report loaded.');

    } catch (e) {
        msg(e.message, true);
    }
};

$('subject').onclick = async () => {

    let s = $('sub').value.trim();

    if (!s)
        return msg('Enter a subject.', true);

    try {
        view = await api(API + '/reports/subject?subject=' + encodeURIComponent(s));
        page = 1;
        render();
        msg('Subject report loaded.');

    } catch (e) {
        msg(e.message, true);
    }
};

$('top').onclick = async () => {

    let n = +$('limit').value;

    if (!Number.isInteger(n) || n < 1 || n > 100)
        return msg('Top limit must be 1-100.', true);

    try {
        view = await api(API + '/reports/top?limit=' + n);
        page = 1;
        render();
        msg('Top scorers loaded.');

    } catch (e) {
        msg(e.message, true);
    }
};

$('prev').onclick = () => {
    if (page > 1) {
        page--;
        render();
    }
};

$('next').onclick = () => {
    if (page < Math.ceil(view.length / size)) {
        page++;
        render();
    }
};

$('shade').onclick = e => {
    if (e.target === $('shade'))
        close();
};

load();