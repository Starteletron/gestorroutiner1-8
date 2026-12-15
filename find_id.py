import subprocess

user_id = "6d2b670f-80fa-47bb-8d22-7b163e3afedd"

# Get all tables and columns that might contain user_id or id
tables_query = "SELECT table_name, column_name FROM information_schema.columns WHERE (column_name LIKE '%user_id%' OR column_name = 'id') AND table_schema = 'public';"
result = subprocess.run(['psql', '-t', '-c', tables_query], capture_output=True, text=True)

found = []
for line in result.stdout.strip().split('\n'):
    if not line.strip(): continue
    table, column = [x.strip() for x in line.split('|')]
    search_query = f"SELECT '{table}' as tbl FROM {table} WHERE \"{column}\"::text = '{user_id}' LIMIT 1;"
    search_result = subprocess.run(['psql', '-t', '-c', search_query], capture_output=True, text=True)
    if search_result.stdout.strip():
        found.append(f"{table} ({column})")

if found:
    print("\n".join(found))
else:
    print("ID not found in public schema.")
