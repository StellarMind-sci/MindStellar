from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
pdfmetrics.registerFont(TTFont('QA',r'C:\Windows\Fonts\msyh.ttc',subfontIndex=0))
c=canvas.Canvas('web/tests/fixtures/import-course.pdf');c.setFont('QA',12);c.drawString(40,780,'学期：测试学期');c.drawString(40,750,'周二 第9节 PDF测试课程 | 张老师 | A101 | 第1-8单周');c.save()
c=canvas.Canvas('web/tests/fixtures/import-table.pdf');c.setFont('QA',10)
for y,row in [(780,['课程名称','星期','节次','周次','教师','地点']),(750,['PDF表格课程','周三','1-2','1-8','李老师','B201'])]:
 for x,text in zip([40,170,235,295,370,450],row):c.drawString(x,y,text)
c.save()
