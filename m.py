import os

extensions = ['.php', '.css', '.js', '.html']
output_file = 'all_files.txt'

with open(output_file, 'w', encoding='utf-8') as out:
    for root, dirs, files in os.walk('.'):
        for file in files:
            if any(file.endswith(ext) for ext in extensions):
                filepath = os.path.join(root, file)
                with open(filepath, 'r', encoding='utf-8') as f:
                    content = f.read()
                out.write(f'\n=== {filepath} ===\n{content}\n')

print('Done!')