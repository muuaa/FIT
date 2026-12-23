#!/usr/bin/env python3
"""Builds every home-screen widget layout and its picker preview from one style, so they all look alike.

Run from android/native:  python3 tools/gen_widgets.py
It writes res/layout/bt_widget*.xml, res/layout/bt_prev_*.xml and res/drawable/bt_*.xml.
The look follows the app: near-black surface, a thin line around it, a small coloured label per section,
big white value, muted grey for the rest, round ticks, thin progress bars.
"""
import os

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LAYOUT = os.path.join(HERE, 'res', 'layout')
DRAW = os.path.join(HERE, 'res', 'drawable')

INK = '#F3F4F8'
MUTED = '#8E93A6'
FAINT = '#5C6174'
DARK = '#07080D'
ACCENT = '#A89BFF'
C = {  # the app's section colours
    'water': '#63C9FF', 'islam': '#7AD9C0', 'habit': '#B9E56F', 'mood': '#FFB47E', 'money': '#FFD86E',
    'supp': '#D3A6FF', 'todo': '#9EAAFF', 'plan': '#A89BFF', 'sleep': '#CBC3FF', 'lift': '#F7B46A',
    'lists': '#8FDBFF', 'us': '#FF9EB5', 'remind': '#A89BFF',
}

NS = 'xmlns:android="http://schemas.android.com/apk/res/android"'


def a(**kw):
    out = []
    for k, v in kw.items():
        if v is None:
            continue
        k = k.rstrip('_').replace('__', ':')
        out.append(f'android:{k}="{v}"')
    return ' '.join(out)


def tv(text='', id=None, size=14, color=INK, bold=False, w='wrap_content', h='wrap_content', weight=None, lines=1, caps=False,
       gravity=None, bg=None, extra=''):
    attrs = a(id=f'@+id/{id}' if id else None, layout_width=w, layout_height=h, layout_weight=weight, gravity=gravity,
              background=bg, maxLines=lines, ellipsize='end' if lines else None, text=text, textColor=color,
              textSize=f'{size}sp', fontFamily='sans-serif-medium' if bold else None, textAllCaps='true' if caps else None,
              letterSpacing='0.06' if caps else None, includeFontPadding='false')
    return f'<TextView {attrs} {extra}/>'


def box(children, id=None, vertical=True, w='match_parent', h='match_parent', weight=None, gravity=None, pad=None,
        bg=None, extra='', root=False):
    attrs = a(id=f'@+id/{id}' if id else None, layout_width=w, layout_height=h, layout_weight=weight,
              orientation='vertical' if vertical else 'horizontal', gravity=gravity, padding=pad, background=bg)
    inner = '\n'.join('    ' + c.replace('\n', '\n    ') for c in children)
    return f'<LinearLayout {NS if root else ""} {attrs} {extra}>\n{inner}\n</LinearLayout>'


def space(weight='1', id=None):
    # RemoteViews can't hold a plain View: a FrameLayout is the allowed spacer.
    return f'<FrameLayout {a(id=f"@+id/{id}" if id else None, layout_width="match_parent", layout_height="0dp", layout_weight=weight)}/>'


def bar(id=None, progress=0, visible=True, top='10dp'):
    return (f'<ProgressBar {a(id=f"@+id/{id}" if id else None, layout_width="match_parent", layout_height="4dp", layout_marginTop=top, max="100", progress=str(progress), progressDrawable="@drawable/bt_progress", indeterminate="false", visibility=None if visible else "gone")} '
            'style="?android:attr/progressBarStyleHorizontal"/>')


def header(emoji, label, color, ids=None, count='', add=False, ids_count=None, ids_add=None, tall=True, id=None):
    kids = []
    if emoji is not None:
        kids.append(tv(emoji, id=(ids or {}).get('emoji'), size=13, extra='android:layout_marginEnd="6dp"'))
    kids.append(tv(label, id=(ids or {}).get('label'), size=11, color=color, bold=True, caps=True))
    if count is not None:
        kids.append(tv(count, id=ids_count, size=12, color=MUTED, w='0dp', weight='1', extra='android:layout_marginStart="6dp"'))
    if add:
        kids.append(tv('+', id=ids_add, size=18, color=DARK, bold=True, w='30dp', h='30dp', gravity='center', bg='@drawable/bt_add', lines=None))
    return box(kids, id=id, vertical=False, h='wrap_content', gravity='center_vertical', extra='android:minHeight="30dp"' if tall else '')


def doc(x):
    return '<?xml version="1.0" encoding="utf-8"?>\n' + x + '\n'


def write(name, xml, folder=LAYOUT):
    with open(os.path.join(folder, name + '.xml'), 'w') as f:
        f.write(doc(xml))


# ------------------------------------------------------------------ drawables

def drawables():
    shape = lambda kind, body: f'<shape {NS} android:shape="{kind}">\n{body}\n</shape>'
    write('bt_widget_bg', shape('rectangle', '    <solid android:color="#F5101219" />\n    <stroke android:width="1dp" android:color="#262A38" />\n    <corners android:radius="26dp" />'), DRAW)
    write('bt_widget_tile', shape('rectangle', '    <solid android:color="#1B1E2A" />\n    <corners android:radius="16dp" />'), DRAW)
    write('bt_widget_avatar', shape('oval', f'    <solid android:color="{C["us"]}" />'), DRAW)
    write('bt_check_on', shape('oval', f'    <solid android:color="{ACCENT}" />\n    <size android:width="20dp" android:height="20dp" />'), DRAW)
    write('bt_check_off', shape('oval', '    <stroke android:width="1.5dp" android:color="#4A4F63" />\n    <size android:width="20dp" android:height="20dp" />'), DRAW)
    write('bt_add', shape('oval', f'    <solid android:color="{ACCENT}" />'), DRAW)
    write('bt_mood_on', shape('rectangle', f'    <solid android:color="#33FFB47E" />\n    <stroke android:width="1dp" android:color="{C["mood"]}" />\n    <corners android:radius="16dp" />'), DRAW)
    write('bt_progress', f'''<layer-list {NS}>
    <item android:id="@android:id/background">
        <shape android:shape="rectangle"><solid android:color="#262A38" /><corners android:radius="2dp" /></shape>
    </item>
    <item android:id="@android:id/progress">
        <clip><shape android:shape="rectangle"><solid android:color="{ACCENT}" /><corners android:radius="2dp" /></shape></clip>
    </item>
</layer-list>''', DRAW)


# ------------------------------------------------------------------ layouts

def one(emoji, label, color, value, sub, progress=None, real=False):
    """A small widget: label on top, a big value, a grey line, and maybe a thin bar."""
    i = (lambda n: n) if real else (lambda n: None)
    return box([
        header(emoji, label, color, ids={'emoji': i('bt_one_emoji'), 'label': i('bt_one_label')}, tall=False, count=None, id=i('bt_one_head')),
        space(id=i('bt_one_gap')),
        tv(value, id=i('bt_one_value'), size=20, bold=True),
        tv(sub, id=i('bt_one_sub'), size=12, color=MUTED, extra='android:layout_marginTop="2dp"'),
        bar(i('bt_one_bar'), progress or 0, visible=progress is not None or real, top='10dp'),
    ], id=i('bt_one_root'), pad='13dp', bg='@drawable/bt_widget_bg', root=True)


def tiny(emoji, value, sub):
    """A 1×1 widget picture: centred emoji, value, line (the code does the same when a widget is that narrow)."""
    return box([
        tv(emoji, size=20, lines=None),
        tv(value, size=17, bold=True, extra='android:layout_marginTop="4dp"'),
        tv(sub, size=11, color=MUTED, extra='android:layout_marginTop="2dp"'),
    ], gravity='center', pad='8dp', bg='@drawable/bt_widget_bg', root=True)


def row(mark, text, side='', dim=False, real=False):
    i = (lambda n: n) if real else (lambda n: None)
    on = mark == 'on'
    kids = []
    if mark:
        kids.append(tv('✓' if on else '', id=i('bt_r_mark'), size=11, color=DARK, bold=True, w='20dp', h='20dp', gravity='center',
                       bg='@drawable/bt_check_on' if on else '@drawable/bt_check_off', extra='android:layout_marginEnd="12dp"'))
    elif real:
        kids.append(tv('', id='bt_r_mark', size=11, color=DARK, bold=True, w='20dp', h='20dp', gravity='center', bg='@drawable/bt_check_off', extra='android:layout_marginEnd="12dp"'))
    kids.append(tv(text, id=i('bt_r_text'), size=14, color=FAINT if dim else INK, w='0dp', weight='1'))
    kids.append(tv(side, id=i('bt_r_side'), size=12, color=MUTED, extra='android:layout_marginStart="8dp"'))
    return box(kids, id=i('bt_r_root'), vertical=False, h='wrap_content', gravity='center_vertical', pad=None,
               extra='android:minHeight="40dp" android:paddingStart="2dp" android:paddingEnd="2dp"', root=real)


def list_layout(emoji, label, color, count='', add=False, progress=None, rows=None, real=False):
    i = (lambda n: n) if real else (lambda n: None)
    kids = [header(emoji, label, color, ids={'emoji': i('bt_l_emoji'), 'label': i('bt_l_title')}, count=count, add=add or real,
                   ids_count=i('bt_l_count'), ids_add=i('bt_l_add'))]
    if real or progress is not None:
        kids.append(bar(i('bt_l_bar'), progress or 0, top='10dp'))
    if real:
        kids.append(f'''<FrameLayout {a(layout_width="match_parent", layout_height="0dp", layout_weight="1", layout_marginTop="6dp")}>
    <ListView {a(id="@+id/bt_l_list", layout_width="match_parent", layout_height="match_parent", divider="@null", dividerHeight="0dp", scrollbars="none")}/>
    {tv('', id='bt_l_empty', size=13, color=MUTED, w='match_parent', h='match_parent', gravity='center', lines=2)}
</FrameLayout>''')
    else:
        kids.append(box(rows or [], h='0dp', weight='1', extra='android:layout_marginTop="6dp"'))
    return box(kids, id=i('bt_l_root'), pad='14dp', bg='@drawable/bt_widget_bg', root=True)


def money(real=False, today='JOD 3.69', month='This month JOD 63.97 · 236 left', chips=(('🍔 Food', '1.30'), ('🚗 Transport', '2.39'), ('🥤 Beverages', '1.50'))):
    i = (lambda n: n) if real else (lambda n: None)
    chip_views = []
    for n, (label, amount) in enumerate(chips, 1):
        chip_views.append(box([
            tv(label, id=i(f'bt_mo_c{n}_l'), size=11, color=MUTED, w='match_parent'),
            tv(amount, id=i(f'bt_mo_c{n}_a'), size=14, bold=True, w='match_parent', extra='android:layout_marginTop="1dp"'),
        ], id=i(f'bt_mo_c{n}'), w='0dp', h='wrap_content', weight='1', bg='@drawable/bt_widget_tile', gravity='center_vertical',
            extra='android:paddingStart="10dp" android:paddingEnd="8dp" android:paddingTop="8dp" android:paddingBottom="8dp" ' + ('android:layout_marginStart="6dp"' if n > 1 else '')))
    return box([
        header('💸', 'Money', C['money'], add=True, ids_add=i('bt_mo_add')),
        space(),
        box([
            tv(today, id=i('bt_mo_today'), size=24, bold=True),
            tv('today', size=13, color=MUTED, extra='android:layout_marginStart="6dp"'),
        ], vertical=False, h='wrap_content', gravity='bottom'),
        tv(month, id=i('bt_mo_month'), size=12, color=MUTED, w='match_parent', extra='android:layout_marginTop="2dp"'),
        space(),
        box(chip_views, vertical=False, h='wrap_content', extra='android:layout_marginTop="8dp"'),
    ], id=i('bt_mo_root'), pad='14dp', bg='@drawable/bt_widget_bg', root=True)


def partner(real=False, initial='B', last='Drank water 💧', sub='2:15 PM · 6 today · tap to nudge'):
    i = (lambda n: n) if real else (lambda n: None)
    return box([
        tv(initial, id=i('bt_p_initial'), size=18, color=DARK, bold=True, w='44dp', h='44dp', gravity='center', bg='@drawable/bt_widget_avatar'),
        box([
            tv('Your partner', size=11, color=C['us'], bold=True, caps=True),
            tv(last, id=i('bt_p_last'), size=15, bold=True, w='match_parent', lines=2, extra='android:layout_marginTop="2dp"'),
            tv(sub, id=i('bt_p_sub'), size=12, color=MUTED, w='match_parent', extra='android:layout_marginTop="2dp"'),
        ], w='0dp', h='wrap_content', weight='1', extra='android:layout_marginStart="12dp"'),
    ], id=i('bt_p_root'), vertical=False, gravity='center_vertical', pad='14dp', bg='@drawable/bt_widget_bg', root=True)


def mood(real=False, picked=4):
    i = (lambda n: n) if real else (lambda n: None)
    faces = ['😞', '😕', '😐', '🙂', '😄']
    cells = [tv(f, id=i(f'bt_m_{n}'), size=22, w='0dp', h='match_parent', weight='1', gravity='center', lines=None,
                bg='@drawable/bt_mood_on' if (not real and n == picked) else '@drawable/bt_widget_tile',
                extra='android:layout_marginStart="6dp"' if n > 1 else '') for n, f in enumerate(faces, 1)]
    return box([
        header('🙂', 'Mood', C['mood'], count='How are you feeling?', ids_count=i('bt_m_title'), tall=False),
        box(cells, vertical=False, h='0dp', weight='1', extra='android:layout_marginTop="8dp" android:minHeight="34dp"'),
    ], id=i('bt_m_root'), pad='12dp', bg='@drawable/bt_widget_bg', root=True)


def week(real=False):
    i = (lambda n: n) if real else (lambda n: None)
    sample = {'habits': ('82%', '74%'), 'water': ('5/6', '4/6'), 'workouts': ('3', '2'), 'sleep': ('7h 10m', '7h 40m')}
    rows = []
    for k, label in (('habits', 'Habits'), ('water', 'Water'), ('workouts', 'Workouts'), ('sleep', 'Sleep')):
        rows.append(box([
            tv(label, size=13, color=MUTED, w='0dp', weight='1.3'),
            tv(sample[k][0] if not real else '—', id=i(f'bt_wk_{k}_me'), size=14, bold=True, w='0dp', weight='1', gravity='end'),
            tv(sample[k][1] if not real else '—', id=i(f'bt_wk_{k}_p'), size=14, bold=True, color=C['us'], w='0dp', weight='1', gravity='end'),
        ], vertical=False, h='0dp', weight='1', gravity='center_vertical'))
    head = box([
        tv('📊', size=13, extra='android:layout_marginEnd="6dp"'),
        tv('This week', size=11, color=ACCENT, bold=True, caps=True, w='0dp', weight='1.3'),
        tv('You', id=i('bt_wk_mh'), size=12, color=MUTED, w='0dp', weight='1', gravity='end'),
        tv('B' if not real else '', id=i('bt_wk_ph'), size=12, color=C['us'], bold=True, w='0dp', weight='1', gravity='end'),
    ], vertical=False, h='wrap_content', gravity='center_vertical', extra='android:minHeight="30dp"')
    return box([head, box(rows, h='0dp', weight='1', extra='android:layout_marginTop="4dp"')], id=i('bt_wk_root'), pad='14dp', bg='@drawable/bt_widget_bg', root=True)


def three(real=False):
    i = (lambda n: n) if real else (lambda n: None)
    tiles = []
    for n, (key, emoji, label, color, value, sub) in enumerate((
            ('water', '💧', 'Water', C['water'], '1.5 L', '+250 ml'),
            ('prayer', '🕌', 'Prayer', C['islam'], 'Asr', 'tap when prayed'),
            ('habits', '🎯', 'Habits', C['habit'], '2/5', '📚 Read'))):
        tiles.append(box([
            box([tv(emoji, id=i(f'bt_w_{key}_emoji'), size=12, extra='android:layout_marginEnd="4dp"'), tv(label, size=10, color=color, bold=True, caps=True)],
                vertical=False, h='wrap_content', gravity='center_vertical'),
            space(),
            tv(value if not real else '—', id=i(f'bt_w_{key}'), size=17, bold=True, w='match_parent'),
            tv(sub if not real else '', id=i(f'bt_w_{key}_sub'), size=11, color=MUTED, w='match_parent'),
        ], id=i(f'bt_w_{key}_tile'), w='0dp', weight='1', pad='10dp', bg='@drawable/bt_widget_tile',
            extra='android:layout_marginStart="6dp"' if n else ''))
    return box(tiles, id=i('bt_w_root'), vertical=False, pad='8dp', bg='@drawable/bt_widget_bg', root=True)


def main():
    drawables()
    # what the code fills in
    write('bt_widget_one', one('✨', 'Better', ACCENT, '—', '', real=True))
    write('bt_widget_row', row('off', '—', real=True))
    write('bt_widget_list', list_layout('✅', '—', ACCENT, real=True))
    write('bt_widget_money', money(real=True, today='—', month='', chips=(('', ''), ('', ''), ('', ''))))
    write('bt_widget_partner', partner(real=True, initial='💞', last='Nothing yet today', sub=''))
    write('bt_widget_mood', mood(real=True))
    write('bt_widget_week', week(real=True))
    write('bt_widget', three(real=True))
    old = os.path.join(LAYOUT, 'bt_widget_grocery.xml')
    if os.path.exists(old):
        os.remove(old)

    # the pictures in the widget picker
    write('bt_prev_quick', three())
    write('bt_prev_water', tiny('💧', '1.5 L', '+250 ml'))
    write('bt_prev_prayer', one('🕌', 'Prayer', C['islam'], 'Asr', 'tap when prayed · 2/5'))
    write('bt_prev_azkar', tiny('🌅', 'Morning', 'azkar'))
    write('bt_prev_habit', one('📚', 'Next habit', C['habit'], 'Read', '2/5 · tap when done'))
    write('bt_prev_istighfar', one('🤲', 'أستغفر الله', C['islam'], '37 / 100', 'tap +1', 37))
    write('bt_prev_salawat', one('🕊️', 'الصلاة على النبي ﷺ', C['islam'], '52 / 100', 'tap +1', 52))
    write('bt_prev_tasbih', tiny('📿', '33', 'tap +1'))
    write('bt_prev_sleep', one('😴', 'Sleep', C['sleep'], '7h 20m', '11:40 PM → 7:00 AM'))
    write('bt_prev_bill', one('🧾', 'Next bill', C['money'], 'Internet · JOD 25', 'In 3 days · tap when paid'))
    write('bt_prev_workout', one('🏋️', 'Workout', C['lift'], 'Push day', 'tap to start · 2 this week'))
    write('bt_prev_money', money())
    write('bt_prev_partner', partner())
    write('bt_prev_mood', mood())
    write('bt_prev_week', week())
    write('bt_prev_habits', list_layout('🎯', 'Habits', C['habit'], '2/5', progress=40, rows=[
        row('off', '💧 Water goal'), row('off', '🧘 Stretch'), row('off', '🌙 Evening azkar')]))
    write('bt_prev_todo', list_layout('☑️', 'To-do', C['todo'], '2 left', add=True, progress=33, rows=[
        row('off', 'Buy milk'), row('off', 'Book dentist')]))
    write('bt_prev_grocery', list_layout('🛒', 'Groceries', C['lists'], '4 to get', add=True, rows=[
        row('off', 'Milk'), row('off', 'Eggs'), row('off', 'Bread'), row('off', 'Tomatoes')]))
    write('bt_prev_supp', list_layout('💊', 'Supplements', C['supp'], '1/3', progress=33, rows=[
        row('off', 'Omega 3'), row('off', 'Magnesium')]))
    write('bt_prev_reminders', list_layout('🔔', 'Reminders', C['remind'], '3 to go today', add=True, rows=[
        row('', '💧 Drink water', '4:00 PM'), row('', '🔔 Take out bins', '9:30 PM'), row('', '😴 Bedtime', '11:30 PM')]))
    write('bt_prev_myreminders', list_layout('📌', 'My reminders', C['remind'], 'pinned', add=True, rows=[
        row('', '🔔 Take out bins', '9:30 PM'), row('', '💊 Iron', 'Tomorrow 9:00 AM'), row('', '📞 Call mum', 'Fri 6:00 PM'), row('', '💳 Pay rent', 'Mon 10:00 AM')]))
    write('bt_prev_event', list_layout('📅', 'Today', C['plan'], '', rows=[
        row('', '🏋️ Gym', '6:00 PM'), row('', '🍽️ Dinner out', '8:30 PM')]))


if __name__ == '__main__':
    main()
