import subprocess
import json

email = "escritorioteste@gmail.com"

# Get all tables and columns that might contain email
tables_query = "SELECT table_name, column_name FROM information_schema.columns WHERE column_name LIKE '%email%' AND table_schema = 'public';"
result = subprocess.run(['psql', '-t', '-c', tables_query], capture_output=True, text=True)

if result.returncode != 0:
    print(f"Error: {result.stderr}")
    exit(1)

found = []
for line in result.stdout.strip().split('\n'):
    if not line.strip(): continue
    table, column = [x.strip() for x in line.split('|')]
    search_query = f"SELECT '{table}' as tbl, \"{column}\" as val FROM {table} WHERE \"{column}\" ILIKE '%{email}%';"
    search_result = subprocess.run(['psql', '-t', '-c', search_query], capture_output=True, text=True)
    if search_result.stdout.strip():
        found.append(search_result.stdout.strip())

if found:
    print("\n".join(found))
else:
    print("Email not found in public schema.")
