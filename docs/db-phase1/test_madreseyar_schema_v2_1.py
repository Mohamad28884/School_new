"""Smoke/constraint tests for madreseyar_schema_v2_1.sql; run with Python 3."""
from pathlib import Path
import sqlite3

SCHEMA = Path(__file__).with_name('madreseyar_schema_v2_1.sql')
con = sqlite3.connect(':memory:')
con.execute('PRAGMA foreign_keys=ON')
con.executescript(SCHEMA.read_text(encoding='utf-8'))

assert con.execute('PRAGMA integrity_check').fetchone()[0] == 'ok'
assert con.execute('PRAGMA foreign_key_check').fetchall() == []

# Basic academic data and class/year consistency.
con.execute("INSERT INTO stages(name) VALUES ('ابتدایی')")
con.execute("INSERT INTO grades(stage_id,name) VALUES (1,'اول')")
con.execute("INSERT INTO classes(grade_id,name,academic_year) VALUES (1,'الف','1405-1406')")
con.execute("INSERT INTO students(student_code,first_name,last_name) VALUES ('S1','علی','رضایی')")
try:
    con.execute("INSERT INTO enrollments(student_id,class_id,academic_year) VALUES (1,1,'1404-1405')")
    raise AssertionError('class/year mismatch was accepted')
except sqlite3.IntegrityError:
    pass
con.execute("INSERT INTO enrollments(student_id,class_id,academic_year) VALUES (1,1,'1405-1406')")

# Balanced journal, immutability and reversal flow.
con.execute("INSERT INTO accounts(code,name,type) VALUES ('100','صندوق','asset')")
con.execute("INSERT INTO accounts(code,name,type) VALUES ('400','درآمد','revenue')")
con.execute("INSERT INTO journal_entries(entry_no,entry_date) VALUES (1,'2026-12-21')")
con.execute("INSERT INTO journal_lines(entry_id,account_id,debit,credit) VALUES (1,1,100,0)")
con.execute("INSERT INTO journal_lines(entry_id,account_id,debit,credit) VALUES (1,2,0,100)")
con.execute("UPDATE journal_entries SET status='posted' WHERE id=1")
try:
    con.execute("UPDATE journal_entries SET description='ویرایش' WHERE id=1")
    raise AssertionError('posted journal was editable')
except sqlite3.IntegrityError:
    pass
con.execute("INSERT INTO journal_entries(entry_no,entry_date,reversal_of) VALUES (2,'2026-12-22',1)")
con.execute("INSERT INTO journal_lines(entry_id,account_id,debit,credit) VALUES (2,1,0,100)")
con.execute("INSERT INTO journal_lines(entry_id,account_id,debit,credit) VALUES (2,2,100,0)")
con.execute("UPDATE journal_entries SET status='posted' WHERE id=2")
con.execute("UPDATE journal_entries SET status='reversed' WHERE id=1")

# Payment allocation caps and automatic installment status.
con.execute("INSERT INTO fees(name,academic_year) VALUES ('شهریه','1405-1406')")
con.execute("INSERT INTO student_fee_assignments(student_id,fee_id,academic_year) VALUES (1,1,'1405-1406')")
con.execute("INSERT INTO installments(assignment_id,student_id,fee_id,due_date,amount) VALUES (1,1,1,'2026-10-01',100)")
con.execute("INSERT INTO payments(student_id,amount,paid_at) VALUES (1,70,'2026-10-01')")
con.execute("INSERT INTO payment_allocations(payment_id,installment_id,amount) VALUES (1,1,70)")
assert con.execute("SELECT status FROM installments WHERE id=1").fetchone()[0] == 'partial'
con.execute("INSERT INTO payments(student_id,amount,paid_at) VALUES (1,40,'2026-10-02')")
try:
    con.execute("INSERT INTO payment_allocations(payment_id,installment_id,amount) VALUES (2,1,40)")
    raise AssertionError('over-allocation was accepted')
except sqlite3.IntegrityError:
    pass

counts = {}
for kind in ('table', 'index', 'trigger'):
    counts[kind] = con.execute(
        "SELECT COUNT(*) FROM sqlite_master WHERE type=? AND name NOT LIKE 'sqlite_%'", (kind,)
    ).fetchone()[0]
print('PASS', counts, 'integrity_check=ok', 'foreign_key_check=empty')
