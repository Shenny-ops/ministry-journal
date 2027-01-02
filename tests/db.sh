R=/home/claude/mj/supabase; Q="psql -h /tmp -p 5544 -U postgres"
$Q -q -d postgres -c "drop database if exists mjt" 2>/dev/null
$Q -q -d postgres -c "create database mjt" || exit 1

$Q -q -v ON_ERROR_STOP=1 -d mjt -f $R/tests/mock_supabase.sql >/dev/null || exit 1
for f in $R/migrations/0*.sql; do $Q -q -v ON_ERROR_STOP=1 -d mjt -f $f >/dev/null 2>/tmp/mig.err || { echo "FAIL $f"; cat /tmp/mig.err; exit 1; }; done
$Q -q -v ON_ERROR_STOP=1 -d mjt -f $R/migrations/013_goal_changes.sql >/dev/null 2>/tmp/mig.err && echo "013 可以重複執行" || cat /tmp/mig.err
$Q -d mjt -f $R/tests/security_test.sql 2>&1 | grep "FAIL\|/.* PASS\|ERROR" | tail -20
