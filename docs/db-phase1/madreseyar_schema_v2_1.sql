-- مدرسه‌یار: اسکیمای رابطه‌ای SQLite (نسخه ۲.۱)
-- مناسب برنامه تک‌کاربره محلی؛ طراحی برای رشد تا حداقل ۱۰۰ هزار دانش‌آموز.
-- مبالغ: INTEGER در کوچک‌ترین واحد پولی مورد استفاده برنامه.
-- تاریخ‌ها: متن ISO-8601؛ تبدیل تاریخ شمسی فقط در لایه نمایش انجام شود.
-- این فایل پایگاه داده خالی ایجاد می‌کند؛ مهاجرت خودکار از app_state نیست.

PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA busy_timeout = 5000;

BEGIN IMMEDIATE;

CREATE TABLE schema_migrations (
    version INTEGER PRIMARY KEY,
    applied_at TEXT NOT NULL DEFAULT (datetime('now')),
    description TEXT
);
CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ساختار آموزشی
CREATE TABLE stages (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE CHECK (length(trim(name)) > 0)
);
CREATE TABLE grades (
    id INTEGER PRIMARY KEY,
    stage_id INTEGER NOT NULL REFERENCES stages(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    UNIQUE(stage_id, name), UNIQUE(id, stage_id)
);
CREATE TABLE classes (
    id INTEGER PRIMARY KEY,
    grade_id INTEGER NOT NULL REFERENCES grades(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    academic_year TEXT NOT NULL CHECK (length(trim(academic_year)) > 0),
    capacity INTEGER CHECK (capacity IS NULL OR capacity >= 0),
    is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0,1)),
    UNIQUE(grade_id, name, academic_year), UNIQUE(id, academic_year)
);

-- دانش‌آموز؛ کلاس جاری از enrollments خوانده می‌شود تا تاریخچه سال‌ها حفظ شود.
CREATE TABLE students (
    id INTEGER PRIMARY KEY,
    student_code TEXT NOT NULL UNIQUE CHECK (length(trim(student_code)) > 0),
    first_name TEXT NOT NULL CHECK (length(trim(first_name)) > 0),
    last_name TEXT NOT NULL CHECK (length(trim(last_name)) > 0),
    national_id TEXT,
    birth_date TEXT,
    gender TEXT,
    phone TEXT,
    address TEXT,
    is_deleted INTEGER NOT NULL DEFAULT 0 CHECK (is_deleted IN (0,1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX uq_students_national_id ON students(national_id)
 WHERE national_id IS NOT NULL AND trim(national_id) <> '';

CREATE TABLE guardians (
    id INTEGER PRIMARY KEY,
    first_name TEXT NOT NULL CHECK (length(trim(first_name)) > 0),
    last_name TEXT NOT NULL CHECK (length(trim(last_name)) > 0),
    national_id TEXT, phone TEXT, job TEXT,
    is_deleted INTEGER NOT NULL DEFAULT 0 CHECK (is_deleted IN (0,1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_guardians_national_id ON guardians(national_id);
CREATE INDEX idx_guardians_phone ON guardians(phone);
CREATE TABLE student_guardians (
    student_id INTEGER NOT NULL REFERENCES students(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    guardian_id INTEGER NOT NULL REFERENCES guardians(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    relation TEXT,
    is_primary INTEGER NOT NULL DEFAULT 0 CHECK (is_primary IN (0,1)),
    PRIMARY KEY(student_id, guardian_id)
);
CREATE UNIQUE INDEX uq_student_primary_guardian ON student_guardians(student_id) WHERE is_primary = 1;

-- هر دانش‌آموز در هر سال تحصیلی یک ثبت‌نام اصلی دارد.
CREATE TABLE enrollments (
    id INTEGER PRIMARY KEY,
    student_id INTEGER NOT NULL REFERENCES students(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    class_id INTEGER NOT NULL,
    academic_year TEXT NOT NULL CHECK (length(trim(academic_year)) > 0),
    status TEXT NOT NULL DEFAULT 'active'
      CHECK (status IN ('active','transferred','withdrawn','graduated','cancelled')),
    enrolled_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(student_id, academic_year),
    FOREIGN KEY (class_id, academic_year) REFERENCES classes(id, academic_year)
      ON UPDATE RESTRICT ON DELETE RESTRICT
);
CREATE INDEX idx_enrollments_class_year ON enrollments(class_id, academic_year, status);
CREATE INDEX idx_enrollments_student ON enrollments(student_id, academic_year);

-- حسابداری
CREATE TABLE accounts (
    id INTEGER PRIMARY KEY,
    code TEXT NOT NULL UNIQUE CHECK (length(trim(code)) > 0),
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    type TEXT NOT NULL CHECK (type IN ('asset','liability','equity','revenue','expense')),
    parent_id INTEGER REFERENCES accounts(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
    CHECK(parent_id IS NULL OR parent_id <> id)
);
CREATE INDEX idx_accounts_parent ON accounts(parent_id);
CREATE TABLE journal_entries (
    id INTEGER PRIMARY KEY,
    entry_no INTEGER NOT NULL UNIQUE,
    entry_date TEXT NOT NULL,
    description TEXT,
    source_type TEXT,
    source_id INTEGER,
    status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','posted','reversed','void')),
    reversal_of INTEGER REFERENCES journal_entries(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    posted_at TEXT
);
CREATE UNIQUE INDEX uq_journal_reversal_of ON journal_entries(reversal_of) WHERE reversal_of IS NOT NULL;
CREATE TABLE journal_lines (
    id INTEGER PRIMARY KEY,
    entry_id INTEGER NOT NULL REFERENCES journal_entries(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    account_id INTEGER NOT NULL REFERENCES accounts(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    debit INTEGER NOT NULL DEFAULT 0 CHECK(debit >= 0),
    credit INTEGER NOT NULL DEFAULT 0 CHECK(credit >= 0),
    memo TEXT,
    CHECK((debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0))
);
CREATE INDEX idx_journal_entries_date ON journal_entries(entry_date, id);
CREATE INDEX idx_journal_entries_source ON journal_entries(source_type, source_id);
CREATE INDEX idx_journal_lines_entry ON journal_lines(entry_id);
CREATE INDEX idx_journal_lines_account ON journal_lines(account_id, entry_id);

-- فقط سند draft قابل تغییر است؛ تبدیل به posted مستلزم تراز بودن سند است.
CREATE TRIGGER trg_journal_line_insert_guard BEFORE INSERT ON journal_lines
WHEN (SELECT status FROM journal_entries WHERE id=NEW.entry_id) <> 'draft'
BEGIN SELECT RAISE(ABORT, 'فقط سند پیش‌نویس قابل ویرایش است'); END;
CREATE TRIGGER trg_journal_line_update_guard BEFORE UPDATE ON journal_lines
WHEN (SELECT status FROM journal_entries WHERE id=OLD.entry_id) <> 'draft'
  OR (SELECT status FROM journal_entries WHERE id=NEW.entry_id) <> 'draft'
BEGIN SELECT RAISE(ABORT, 'خطوط سند قطعی قابل ویرایش نیستند'); END;
CREATE TRIGGER trg_journal_line_delete_guard BEFORE DELETE ON journal_lines
WHEN (SELECT status FROM journal_entries WHERE id=OLD.entry_id) <> 'draft'
BEGIN SELECT RAISE(ABORT, 'خطوط سند قطعی قابل حذف نیستند'); END;
CREATE TRIGGER trg_journal_post_validate BEFORE UPDATE OF status ON journal_entries
WHEN NEW.status='posted' AND OLD.status <> 'posted'
BEGIN
 SELECT CASE WHEN (SELECT COUNT(*) FROM journal_lines WHERE entry_id=NEW.id) < 2
   THEN RAISE(ABORT, 'سند حسابداری باید حداقل دو ردیف داشته باشد') END;
 SELECT CASE WHEN (SELECT COALESCE(SUM(debit),0) FROM journal_lines WHERE entry_id=NEW.id)
                    <> (SELECT COALESCE(SUM(credit),0) FROM journal_lines WHERE entry_id=NEW.id)
   THEN RAISE(ABORT, 'سند حسابداری تراز نیست') END;
 SELECT CASE WHEN (SELECT COALESCE(SUM(debit),0) FROM journal_lines WHERE entry_id=NEW.id) <= 0
   THEN RAISE(ABORT, 'مبلغ سند باید بزرگ‌تر از صفر باشد') END;
END;
CREATE TRIGGER trg_journal_post_timestamp AFTER UPDATE OF status ON journal_entries
WHEN NEW.status='posted' AND OLD.status <> 'posted'
BEGIN UPDATE journal_entries SET posted_at=datetime('now') WHERE id=NEW.id; END;
CREATE TRIGGER trg_journal_entry_update_guard BEFORE UPDATE ON journal_entries
WHEN OLD.status IN ('posted','reversed') AND (
 NEW.entry_no <> OLD.entry_no OR NEW.entry_date <> OLD.entry_date OR
 COALESCE(NEW.description,'') <> COALESCE(OLD.description,'') OR
 COALESCE(NEW.source_type,'') <> COALESCE(OLD.source_type,'') OR
 COALESCE(NEW.source_id,-1) <> COALESCE(OLD.source_id,-1) OR
 COALESCE(NEW.reversal_of,-1) <> COALESCE(OLD.reversal_of,-1) OR
 (NEW.status <> OLD.status AND NOT (OLD.status='posted' AND NEW.status='reversed' AND
  EXISTS (SELECT 1 FROM journal_entries r WHERE r.reversal_of=OLD.id AND r.status='posted'))))
BEGIN SELECT RAISE(ABORT, 'سند قطعی قابل ویرایش نیست؛ اصلاح با سند معکوس انجام شود'); END;
CREATE TRIGGER trg_journal_reversal_validate BEFORE INSERT ON journal_entries
WHEN NEW.reversal_of IS NOT NULL
BEGIN
 SELECT CASE WHEN (SELECT status FROM journal_entries WHERE id=NEW.reversal_of) <> 'posted'
 THEN RAISE(ABORT, 'فقط سند قطعی و معکوس‌نشده قابل معکوس کردن است') END;
END;

-- شهریه و اقساط
CREATE TABLE fees (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL CHECK(length(trim(name)) > 0),
    grade_id INTEGER REFERENCES grades(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    academic_year TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
    UNIQUE(name, grade_id, academic_year)
);
CREATE TABLE fee_items (
    id INTEGER PRIMARY KEY,
    fee_id INTEGER NOT NULL REFERENCES fees(id) ON UPDATE RESTRICT ON DELETE CASCADE,
    title TEXT NOT NULL CHECK(length(trim(title)) > 0),
    amount INTEGER NOT NULL CHECK(amount >= 0)
);
CREATE TABLE student_fee_assignments (
    id INTEGER PRIMARY KEY,
    student_id INTEGER NOT NULL REFERENCES students(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    fee_id INTEGER NOT NULL REFERENCES fees(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    academic_year TEXT NOT NULL,
    discount_amount INTEGER NOT NULL DEFAULT 0 CHECK(discount_amount >= 0),
    assigned_at TEXT NOT NULL DEFAULT (datetime('now')),
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','cancelled','closed')),
    UNIQUE(student_id, fee_id, academic_year)
);
CREATE INDEX idx_sfa_student_year ON student_fee_assignments(student_id, academic_year, status);
CREATE TABLE installments (
    id INTEGER PRIMARY KEY,
    assignment_id INTEGER REFERENCES student_fee_assignments(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    student_id INTEGER NOT NULL REFERENCES students(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    fee_id INTEGER REFERENCES fees(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    due_date TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK(amount >= 0),
    status TEXT NOT NULL DEFAULT 'unpaid' CHECK(status IN ('unpaid','partial','paid','cancelled')),
    description TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_installments_student_status ON installments(student_id, status, due_date);
CREATE INDEX idx_installments_due ON installments(due_date, status);
CREATE INDEX idx_installments_assignment ON installments(assignment_id);

CREATE TABLE payments (
    id INTEGER PRIMARY KEY,
    student_id INTEGER NOT NULL REFERENCES students(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    amount INTEGER NOT NULL CHECK(amount > 0),
    paid_at TEXT NOT NULL,
    method TEXT,
    reference_no TEXT,
    journal_entry_id INTEGER REFERENCES journal_entries(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX uq_payments_method_reference ON payments(method, reference_no)
 WHERE reference_no IS NOT NULL AND trim(reference_no) <> '';
CREATE INDEX idx_payments_student_date ON payments(student_id, paid_at, id);
CREATE TABLE payment_allocations (
    id INTEGER PRIMARY KEY,
    payment_id INTEGER NOT NULL REFERENCES payments(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    installment_id INTEGER NOT NULL REFERENCES installments(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    amount INTEGER NOT NULL CHECK(amount > 0),
    UNIQUE(payment_id, installment_id)
);
CREATE INDEX idx_payment_allocations_installment ON payment_allocations(installment_id);
CREATE TRIGGER trg_payment_allocation_insert_check BEFORE INSERT ON payment_allocations
BEGIN
 SELECT CASE WHEN (SELECT student_id FROM payments WHERE id=NEW.payment_id)
                       <> (SELECT student_id FROM installments WHERE id=NEW.installment_id)
   THEN RAISE(ABORT, 'پرداخت و قسط متعلق به یک دانش‌آموز نیستند') END;
 SELECT CASE WHEN COALESCE((SELECT SUM(amount) FROM payment_allocations WHERE payment_id=NEW.payment_id),0)+NEW.amount
                       > (SELECT amount FROM payments WHERE id=NEW.payment_id)
   THEN RAISE(ABORT, 'مجموع تخصیص‌ها از مبلغ پرداخت بیشتر است') END;
 SELECT CASE WHEN COALESCE((SELECT SUM(amount) FROM payment_allocations WHERE installment_id=NEW.installment_id),0)+NEW.amount
                       > (SELECT amount FROM installments WHERE id=NEW.installment_id)
   THEN RAISE(ABORT, 'مجموع پرداخت‌های تخصیص‌یافته از مبلغ قسط بیشتر است') END;
END;
CREATE TRIGGER trg_payment_allocation_update_check BEFORE UPDATE ON payment_allocations
BEGIN
 SELECT CASE WHEN (SELECT student_id FROM payments WHERE id=NEW.payment_id)
                       <> (SELECT student_id FROM installments WHERE id=NEW.installment_id)
   THEN RAISE(ABORT, 'پرداخت و قسط متعلق به یک دانش‌آموز نیستند') END;
 SELECT CASE WHEN COALESCE((SELECT SUM(amount) FROM payment_allocations WHERE payment_id=NEW.payment_id AND id<>OLD.id),0)+NEW.amount
                       > (SELECT amount FROM payments WHERE id=NEW.payment_id)
   THEN RAISE(ABORT, 'مجموع تخصیص‌ها از مبلغ پرداخت بیشتر است') END;
 SELECT CASE WHEN COALESCE((SELECT SUM(amount) FROM payment_allocations WHERE installment_id=NEW.installment_id AND id<>OLD.id),0)+NEW.amount
                       > (SELECT amount FROM installments WHERE id=NEW.installment_id)
   THEN RAISE(ABORT, 'مجموع پرداخت‌های تخصیص‌یافته از مبلغ قسط بیشتر است') END;
END;

CREATE TRIGGER trg_payment_amount_update_guard BEFORE UPDATE OF amount ON payments
WHEN NEW.amount < COALESCE((SELECT SUM(amount) FROM payment_allocations WHERE payment_id=OLD.id),0)
BEGIN SELECT RAISE(ABORT, 'مبلغ پرداخت نمی‌تواند کمتر از مجموع تخصیص‌های آن باشد'); END;
CREATE TRIGGER trg_installment_amount_update_guard BEFORE UPDATE OF amount ON installments
WHEN NEW.amount < COALESCE((SELECT SUM(amount) FROM payment_allocations WHERE installment_id=OLD.id),0)
BEGIN SELECT RAISE(ABORT, 'مبلغ قسط نمی‌تواند کمتر از مبالغ پرداخت‌شده باشد'); END;
CREATE TRIGGER trg_payment_allocation_insert_status AFTER INSERT ON payment_allocations
BEGIN UPDATE installments SET status=CASE
 WHEN (SELECT COALESCE(SUM(amount),0) FROM payment_allocations WHERE installment_id=NEW.installment_id)>=amount THEN 'paid'
 WHEN (SELECT COALESCE(SUM(amount),0) FROM payment_allocations WHERE installment_id=NEW.installment_id)>0 THEN 'partial'
 ELSE 'unpaid' END WHERE id=NEW.installment_id; END;
CREATE TRIGGER trg_payment_allocation_update_status_old AFTER UPDATE ON payment_allocations
BEGIN UPDATE installments SET status=CASE
 WHEN (SELECT COALESCE(SUM(amount),0) FROM payment_allocations WHERE installment_id=OLD.installment_id)>=amount THEN 'paid'
 WHEN (SELECT COALESCE(SUM(amount),0) FROM payment_allocations WHERE installment_id=OLD.installment_id)>0 THEN 'partial'
 ELSE 'unpaid' END WHERE id=OLD.installment_id; END;
CREATE TRIGGER trg_payment_allocation_update_status_new AFTER UPDATE ON payment_allocations
BEGIN UPDATE installments SET status=CASE
 WHEN (SELECT COALESCE(SUM(amount),0) FROM payment_allocations WHERE installment_id=NEW.installment_id)>=amount THEN 'paid'
 WHEN (SELECT COALESCE(SUM(amount),0) FROM payment_allocations WHERE installment_id=NEW.installment_id)>0 THEN 'partial'
 ELSE 'unpaid' END WHERE id=NEW.installment_id; END;
CREATE TRIGGER trg_payment_allocation_delete_status AFTER DELETE ON payment_allocations
BEGIN UPDATE installments SET status=CASE
 WHEN (SELECT COALESCE(SUM(amount),0) FROM payment_allocations WHERE installment_id=OLD.installment_id)>=amount THEN 'paid'
 WHEN (SELECT COALESCE(SUM(amount),0) FROM payment_allocations WHERE installment_id=OLD.installment_id)>0 THEN 'partial'
 ELSE 'unpaid' END WHERE id=OLD.installment_id; END;
CREATE TRIGGER trg_assignment_fee_year_check BEFORE INSERT ON student_fee_assignments
BEGIN SELECT CASE WHEN (SELECT academic_year FROM fees WHERE id=NEW.fee_id) <> NEW.academic_year
 THEN RAISE(ABORT, 'سال تحصیلی انتساب با سال شهریه یکسان نیست') END; END;
CREATE TRIGGER trg_installment_assignment_check BEFORE INSERT ON installments
WHEN NEW.assignment_id IS NOT NULL
BEGIN
 SELECT CASE WHEN (SELECT student_id FROM student_fee_assignments WHERE id=NEW.assignment_id) <> NEW.student_id
 THEN RAISE(ABORT, 'دانش‌آموز قسط با انتساب شهریه یکسان نیست') END;
 SELECT CASE WHEN NEW.fee_id IS NOT NULL AND
 (SELECT fee_id FROM student_fee_assignments WHERE id=NEW.assignment_id) <> NEW.fee_id
 THEN RAISE(ABORT, 'شهریه قسط با انتساب شهریه یکسان نیست') END;
END;

-- هزینه‌ها
CREATE TABLE expenses (
    id INTEGER PRIMARY KEY,
    title TEXT NOT NULL CHECK(length(trim(title)) > 0),
    amount INTEGER NOT NULL CHECK(amount > 0),
    expense_date TEXT NOT NULL,
    category TEXT,
    account_id INTEGER REFERENCES accounts(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    journal_entry_id INTEGER REFERENCES journal_entries(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_expenses_date ON expenses(expense_date, id);
CREATE INDEX idx_expenses_category_date ON expenses(category, expense_date);

-- کارکنان و حقوق
CREATE TABLE staff (
    id INTEGER PRIMARY KEY,
    first_name TEXT NOT NULL CHECK(length(trim(first_name)) > 0),
    last_name TEXT NOT NULL CHECK(length(trim(last_name)) > 0),
    national_id TEXT, phone TEXT, position TEXT, hired_at TEXT,
    is_deleted INTEGER NOT NULL DEFAULT 0 CHECK(is_deleted IN (0,1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX uq_staff_national_id ON staff(national_id)
 WHERE national_id IS NOT NULL AND trim(national_id) <> '';
CREATE TABLE payroll (
    id INTEGER PRIMARY KEY,
    staff_id INTEGER NOT NULL REFERENCES staff(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    period TEXT NOT NULL,
    base_salary INTEGER NOT NULL DEFAULT 0 CHECK(base_salary >= 0),
    allowances INTEGER NOT NULL DEFAULT 0 CHECK(allowances >= 0),
    deductions INTEGER NOT NULL DEFAULT 0 CHECK(deductions >= 0),
    net_pay INTEGER NOT NULL CHECK(net_pay >= 0),
    journal_entry_id INTEGER REFERENCES journal_entries(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    paid_at TEXT,
    UNIQUE(staff_id, period)
);

-- ورود گروهی و خطاها
CREATE TABLE import_batches (
    id INTEGER PRIMARY KEY,
    file_name TEXT,
    started_at TEXT NOT NULL DEFAULT (datetime('now')),
    finished_at TEXT,
    total_rows INTEGER NOT NULL DEFAULT 0 CHECK(total_rows >= 0),
    success_rows INTEGER NOT NULL DEFAULT 0 CHECK(success_rows >= 0),
    failed_rows INTEGER NOT NULL DEFAULT 0 CHECK(failed_rows >= 0),
    status TEXT NOT NULL DEFAULT 'running'
      CHECK(status IN ('running','completed','completed_with_errors','failed','cancelled')),
    notes TEXT,
    CHECK(success_rows + failed_rows <= total_rows)
);
CREATE TABLE import_errors (
    id INTEGER PRIMARY KEY,
    batch_id INTEGER NOT NULL REFERENCES import_batches(id) ON UPDATE RESTRICT ON DELETE CASCADE,
    row_no INTEGER NOT NULL CHECK(row_no > 0),
    field TEXT,
    message TEXT NOT NULL,
    raw_data TEXT
);
CREATE INDEX idx_import_errors_batch ON import_errors(batch_id, row_no);

-- گزارش تغییرات؛ اطلاعات حساس غیرضروری در details ثبت نشود.
CREATE TABLE audit_logs (
    id INTEGER PRIMARY KEY,
    at TEXT NOT NULL DEFAULT (datetime('now')),
    actor TEXT,
    action TEXT NOT NULL,
    table_name TEXT,
    record_id INTEGER,
    details TEXT
);
CREATE INDEX idx_audit_logs_at ON audit_logs(at, id);
CREATE INDEX idx_audit_logs_record ON audit_logs(table_name, record_id);

-- ایندکس‌های جست‌وجو و صفحه‌بندی
CREATE INDEX idx_students_name_id ON students(last_name, first_name, id) WHERE is_deleted=0;
CREATE INDEX idx_students_phone ON students(phone) WHERE phone IS NOT NULL;
CREATE INDEX idx_students_created ON students(created_at, id);

INSERT INTO schema_migrations(version, description)
VALUES (21, 'Enrollment-year integrity, payment allocation guards, installment status automation, journal reversals');

COMMIT;

-- کنترل پس از ایجاد:
-- PRAGMA foreign_key_check;
-- PRAGMA integrity_check;
-- نکته اجرایی: هر عملیات مالی باید در یک transaction واحد انجام شود.
-- پس از تخصیص پرداخت، وضعیت قسط از مجموع payment_allocations محاسبه و به‌روزرسانی شود.
-- برای قطعی کردن سند، ابتدا همه journal_lines درج و سپس status='posted' شود.
-- ورود اکسل باید خارج از UI thread و در دسته‌های آزمایش‌شده (مثلاً ۵۰۰ تا ۱۰۰۰ ردیف) انجام شود.
