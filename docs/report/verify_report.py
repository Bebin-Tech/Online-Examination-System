"""Render all report pages and make contact sheets for visual QA."""
from pathlib import Path
import json, shutil, subprocess
from PIL import Image, ImageDraw
from pypdf import PdfReader

ROOT=Path(__file__).resolve().parents[2]
PDF=ROOT/'output/pdf/Commerce-Exam-Portal-Project-Documentation.pdf'
TMP=ROOT/'tmp/pdfs'
TMP.mkdir(parents=True,exist_ok=True)
poppler=shutil.which('pdftoppm')
if not poppler:raise SystemExit('Put Poppler pdftoppm on PATH.')
subprocess.run([poppler,'-scale-to','1000','-png',str(PDF),str(TMP/'page')],check=True)
files=sorted(TMP.glob('page-*.png'))
assert len(files)==80,len(files)
for batch in range(4):
    sheet=Image.new('RGB',(1400,1900),'#e4e8f1')
    draw=ImageDraw.Draw(sheet)
    for index,path in enumerate(files[batch*20:(batch+1)*20]):
        image=Image.open(path).convert('RGB');image.thumbnail((324,345))
        x=(index%4)*350+(350-image.width)//2;y=(index//4)*380+20
        sheet.paste(image,(x,y));draw.text(((index%4)*350+15,y+347),f'PAGE {batch*20+index+1:02d}',fill='#17243c')
    sheet.save(TMP/f'contact-{batch+1}.png')
reader=PdfReader(PDF)
assert len(reader.pages)==80
for number,page in enumerate(reader.pages,1):
    text=page.extract_text()
    assert len(text)>150,(number,'sparse extraction')
    if number>1:assert f'{number:02d} / 80' in text,(number,'footer')
all_text='\n'.join(p.extract_text() for p in reader.pages)
for expected in ['leaderboard_opt_in','answer_revision','deadline_at','407.052','37.50','100.00']:
    assert expected in all_text,expected
for bad in ['Adm-5pE','Stu-CHwc','eyJhbGci','TODO','servernow','deadlineat']:
    assert bad not in all_text,bad
print(json.dumps({'pages':len(reader.pages),'renders':len(files),'contact_sheets':4,'footer_and_identifier_checks':'passed','pdf_bytes':PDF.stat().st_size},indent=2))
