const reviewSubjects={
  chinese:'语文', math:'数学', english:'英语', physics:'物理', chemistry:'化学', biology:'生物',
};
const reviewChapter=(subject,id,band,name,topics)=>{
  const entries=topics.map(([id,label])=>[subject+'-'+id,label]);
  chemistryChapters.push({subject,id:subject+'-'+id,band,name,topics:entries});
  for(const [id,label] of entries)chemistryTopics.set(id,{subject,name:label,band});
};
for(const chapter of chemistryChapters)chapter.subject='chemistry';
for(const topic of chemistryTopics.values())topic.subject='chemistry';
reviewChapter('chinese','junior','junior','阅读与表达',[['summary','内容概括'],['argument','观点与论据']]);
reviewChapter('chinese','reading','senior','现代文阅读',[['information','信息筛选与推断'],['literary','文学类文本分析']]);
reviewChapter('chinese','language','senior','古诗文与语言',[['classical','文言词义与翻译'],['poetry','古诗鉴赏'],['language','语言文字运用']]);
reviewChapter('chinese','writing','senior','写作',[['essay','材料作文与论证']]);
reviewChapter('math','junior','junior','代数与几何',[['linear','一次函数'],['triangle','勾股定理']]);
reviewChapter('math','functions','senior','函数与代数',[['function','函数性质'],['derivative','导数'],['sequence','数列']]);
reviewChapter('math','geometry','senior','几何与统计',[['conic','解析几何'],['space','立体几何'],['probability','概率与计数']]);
reviewChapter('english','junior','junior','句子基础',[['tense','基本时态'],['sentence','简单句与疑问句']]);
reviewChapter('english','reading','senior','阅读与词汇',[['inference','阅读推断'],['cloze','完形搭配'],['vocabulary','语境词义']]);
reviewChapter('english','writing','senior','语法与写作',[['grammar','从句与非谓语'],['writing','应用文写作'],['continuation','读后续写']]);
reviewChapter('physics','junior','junior','物理基础',[['unit','单位与测量'],['circuit','简单电路']]);
reviewChapter('physics','mechanics','senior','力学',[['kinematics','运动学'],['newton','牛顿运动定律'],['energy','功与能'],['momentum','动量']]);
reviewChapter('physics','electricity','senior','电磁学',[['field','电场'],['magnetism','磁场'],['induction','电磁感应']]);
reviewChapter('physics','waves','senior','振动、波与光',[['wave','机械波与光学']]);
reviewChapter('biology','junior','junior','生命基础',[['cell-basic','细胞基础'],['ecosystem-basic','生态系统入门']]);
reviewChapter('biology','cell','senior','分子与细胞',[['cell','细胞膜与运输'],['metabolism','细胞代谢']]);
reviewChapter('biology','genetics','senior','遗传与进化',[['genetics','遗传规律'],['variation','变异与进化']]);
reviewChapter('biology','ecology','senior','稳态与生态',[['homeostasis','稳态与调节'],['plants','植物激素'],['ecosystem','生态系统']]);

const reviewLesson=(topic,modes,recall,question)=>chemLesson(topic,modes,recall,question);
reviewLesson('chinese-summary',['concept'],['概括一件事时，应优先回答哪几个问题？','谁在什么情况下做了什么，结果怎样。','保留最能说明事件的要素，省略与主题无关的细节。'],['“小雨看到路上积水，提醒同学绕开，几人平安到校。”最合适的概括是？','B','人物、行动和结果都能在原句中找到。',['雨下得很大','小雨提醒同学绕开积水并平安到校','同学都没带伞','学校临时停课']]);
reviewLesson('chinese-argument',['concept'],['论点和论据各回答什么问题？','论点回答作者主张什么，论据回答凭什么。','例子和数据是论据，需要通过推理与论点相连。'],['“学校应延长图书馆开放时间”后，哪项最能作直接证据？','C','有明确相关性的数据能支持存在晚间需求。',['图书馆外墙是白色的','我喜欢蓝色','问卷中多数晚课学生只能在现有闭馆时间后到馆','学校运动会在五月']]);
reviewLesson('chinese-information',['concept'],['从材料推出结论前，先核对哪两类限定？','范围和条件。','重点圈出“部分”“在……条件下”“平均”等限定，再比对选项。'],['“试点班中，多数学生更愿在白天使用图书馆。”可以推出什么？','A','判断只能落在样本范围与原有程度上。',['试点班有一部分学生白天使用意愿更强','全校学生都喜欢白天去','延长夜间开放一定无效','试点班无人夜间使用']]);
reviewLesson('chinese-literary',['concept'],['分析人物形象时，答案通常需要哪两部分？','人物特征和相应文本依据。','从动作或言语还原情境，再归纳特征。'],['“她把唯一一件干衣服让给孩子，自己裹着湿外套。”最能说明什么？','B','把便利主动让给对方是直接依据。',['粗心大意','愿意照顾孩子','擅长缝纫','拒绝帮助别人']]);
reviewLesson('chinese-classical',['concept'],['文言翻译时，怎样处理省略的主语？','依据上下文补出能确定的主语。','不要凭现代语感添加原文没有的动作或人物。'],['“吾尝终日而思矣”的“尝”在这里是？','C','这里表示曾经发生的经历。',['品味','常常','曾经','偿还']]);
reviewLesson('chinese-poetry',['concept'],['分析诗中的意象，可以依次说明什么？','意象的具体特征、营造的氛围和表达的情感。','情感判断要结合整首诗的语境。'],['诗中同时写到“寒雨”“孤舟”，首先适合做什么？','A','先从文本描述出发，再结合其余诗句判断情感。',['说明景物特点与氛围','断言作者因贬谪而悲伤','只列出两个名词','查作者籍贯来代替分析']]);
reviewLesson('chinese-language',['concept'],['检查搭配不当时如何快速抓主干？','暂时略去修饰语，先找主语、谓语和宾语。','读清主谓和动宾关系后，再检查修饰成分。'],['哪一句的动宾搭配最恰当？','D','“改善”可与“学习环境”搭配。',['维持这场错误','增加学习环境','形成分数的提高','改善学习环境']]);
reviewLesson('chinese-essay',['concept'],['写材料作文时，举例之后还要补哪一步？','分析例子怎样支持分论点。','可解释因果、条件或对照，完成从事实到主张的推理。'],['论证“容错能鼓励尝试”时，哪句真正承担论证？','B','降低失败代价与愿意尝试之间建立了因果联系。',['我曾尝试过','失败代价降低，尝试的风险随之下降','这件事非常重要','众所周知，尝试有好有坏']]);

reviewLesson('math-linear',['concept'],['一次函数 y = kx + b 中 k 的几何意义是什么？','直线的斜率。','k 大于零时，函数在定义域内递增。'],['y = −2x + 3 与 y 轴交点的纵坐标是多少？','C','令 x = 0，得到 y = 3。',['−2','0','3','2']]);
reviewLesson('math-triangle',['concept'],['直角三角形两直角边为 a、b，斜边为 c，写出勾股定理。','a² + b² = c²。','等式成立的前提是三角形有一个直角。'],['直角边长分别是 6 和 8，斜边为？','B','√(36 + 64) = 10。',['9','10','12','14']]);
reviewLesson('math-function',['concept'],['函数具有奇偶性时，定义域要满足什么条件？','定义域关于原点对称。','如果 x 在定义域中，−x 也必须在。'],['下列哪个函数在其自然定义域内是奇函数？','C','x³ 是奇函数，其他分别是偶函数或定义域不对称。',['x²','|x|','x³','√x']]);
reviewLesson('math-derivative',['principles'],['f 在一个开区间内可导且 f′(x) > 0，能判定什么？','f 在该区间严格递增。','判定针对整个区间，孤立一点的导数符号不足以判断一段的单调性。'],['f(x) = x³ − 3x 在哪个开区间上单调递减？','B','f′(x) = 3x² − 3，在 |x| < 1 时为负。',['(−∞, −1)','(−1, 1)','(1, +∞)','(0, +∞)']]);
reviewLesson('math-sequence',['principles'],['写出首项 a₁、公差 d 的等差数列通项。','aₙ = a₁ + (n−1)d。','从首项到第 n 项共有 n−1 次增加。'],['等差数列 a₂ = 5，a₅ = 14，则 a₁ 等于多少？','A','3d = 9，所以 d = 3，a₁ = 2。',['2','3','4','5']]);
reviewLesson('math-conic',['structure'],['写出焦点在 x 轴上的椭圆中 a、b、c 的关系。','c² = a² − b²，其中 a > b > 0。','a 是半长轴，b 是半短轴，c 是焦半距。'],['x²/9 + y²/5 = 1 的焦距是？','D','c = √(9−5) = 2，焦距是 2c = 4。',['1','2','3','4']]);
reviewLesson('math-space',['structure'],['证明直线垂直平面，可以证明它与平面内哪两条直线垂直？','两条相交直线。','两条平行线无法提供两个独立的方向。'],['单位正方体的一条体对角线长度是？','C','底面对角线为 √2，再与高 1 由勾股定理得 √3。',['1','√2','√3','2']]);
reviewLesson('math-probability',['principles'],['若 A 与 B 独立，P(A∩B) 如何计算？','P(A) × P(B)。','独立是乘法化简的前提。'],['两次独立抛掷均匀硬币，至少一次正面的概率是？','D','补集为两次均反面，概率 1/4。',['1/4','1/3','1/2','3/4']]);

reviewLesson('english-tense',['concept'],['一般过去时常用来表达什么？','过去某时发生的动作或存在的状态。','yesterday、last week 等词常提示明确的过去时间。'],['I ___ my homework yesterday.','B','yesterday 指过去的时间，谓语用一般过去时。',['finish','finished','am finishing','will finish']]);
reviewLesson('english-sentence',['concept'],['一般疑问句中，主语为第三人称单数且用 does 提问时，行为动词用什么形式？','动词原形。','人称和时态已经由 does 表达。'],['Which sentence is correct?','D','Does 之后用动词原形 like。',['Does she likes tea?','Do she like tea?','Is she like tea?','Does she like tea?']]);
reviewLesson('english-inference',['concept'],['阅读推断题怎样避免过度推断？','找能直接支撑判断的语句，再比较选项的范围和语气。','将 always、only 等绝对词与证据仔细比对。'],['“Although Mia was tired, she stayed to help clean up.” What can we infer?','A','她虽累仍留下帮忙，体现了愿意帮忙。',['Mia was willing to help.','Mia did all the work alone.','Mia never gets tired.','Mia was paid to stay.']]);
reviewLesson('english-cloze',['concept'],['完成一句有 however 的完形时，应先判断什么逻辑？','前后转折。','用同句或相邻句信息选与转折关系匹配的词。'],['The route looked easy. However, the last hill was surprisingly ___.','C','However 表示转折，steep 与前文 looked easy 形成对照。',['flat','short','steep','empty']]);
reviewLesson('english-vocabulary',['concept'],['遇到生词后面的 “that is” 时，可以怎样推断词义？','把后面的话当作解释或重述。','比较前后成分的指代关系，再代回原句验证。'],['“The vase is fragile, so handle it with care.” What does fragile mean?','B','轻拿轻放说明物品易碎。',['very heavy','easily broken','made of metal','unusually expensive']]);
reviewLesson('english-grammar',['structure'],['什么关系下常用过去分词作定语？','被修饰名词与动词之间通常是被动关系。','还要结合语义判断是否表示已完成。'],['The article ___ by our class monitor appeared online.','C','article 与 write 之间是被动关系，written 作后置定语。',['writing','writes','written','has written']]);
reviewLesson('english-writing',['concept'],['写邀请邮件，至少要明确哪三类信息？','邀请事项、时间地点以及希望对方怎样回应。','正文通常先交代写信意图，再给细节。'],['Which sentence best states an invitation?','A','句子同时表达邀请并交代活动及时间。',['Would you like to join our reading club this Friday?','I am writing again.','The weather was fine.','Thank you for yesterday.']]);
reviewLesson('english-continuation',['concept'],['续写第一段的末尾应怎样承接第二段？','把情节推进到第二段首句所需要的状态。','对准人物、事件、情绪和叙事视角。'],['下一段首句为“I finally handed the note to Leo.”，上一段末尾哪项衔接最好？','B','前段结束在准备递纸条的动作，可自然接到下一段。',['I never wrote to anyone.','I held the note and walked toward Leo.','Leo had left a year before.','I tore the note into pieces.']]);

reviewLesson('physics-unit',['concept'],['国际单位制中速度和加速度的单位分别是？','m/s 和 m/s²。','加速度是速度变化量与对应时间之比。'],['72 km/h 等于多少 m/s？','C','从 km/h 转换到 m/s，除以 3.6。',['10','18','20','36']]);
reviewLesson('physics-circuit',['concept'],['两个电阻串联时，电流与总电阻满足什么关系？','通过两电阻的电流相同，总电阻等于两电阻之和。','各电阻上的电压按电阻值分配。'],['2 Ω 与 4 Ω 串联接在 12 V 理想电源上，通过两电阻的电流为？','B','总电阻 6 Ω，I = U/R = 2 A。',['1 A','2 A','3 A','6 A']]);
reviewLesson('physics-kinematics',['principles'],['速度—时间图像的斜率和与时间轴间的有向面积各表示什么？','斜率表示加速度，有向面积表示位移。','时间轴下方面积算负，路程则对各段取绝对值后相加。'],['物体速度由 2 m/s 匀增至 8 m/s，用时 3 s，位移为？','D','平均速度是 5 m/s，位移是 15 m。',['6 m','9 m','12 m','15 m']]);
reviewLesson('physics-newton',['principles'],['同一物体的合力与加速度在方向上有什么关系？','方向相同。','加速度可以与速度不同向。'],['质量 2 kg 的物体在水平面上受 6 N 向右、2 N 向左的水平力，竖直方向平衡。加速度为？','A','水平合力 4 N 向右，除以质量得 2 m/s² 向右。',['2 m/s² 向右','4 m/s² 向右','2 m/s² 向左','0']]);
reviewLesson('physics-energy',['principles'],['动能定理中谁的功等于动能变化量？','合力做的总功。','可以先分别算各力做功再取代数和。'],['质量 1 kg 的物体从静止开始运动，合力做功 8 J，末速度是多少？','B','由 mv²/2 = 8，得 v = 4 m/s。',['2 m/s','4 m/s','8 m/s','16 m/s']]);
reviewLesson('physics-momentum',['principles'],['使用系统动量守恒定律时，要核对哪个条件？','系统所受外力的总冲量为零，或在所考察方向上为零。','系统内力彼此抵消，对系统总动量没有净贡献。'],['两车在光滑水平面上碰后粘在一起。可以直接用于求共同速度的守恒量是？','C','水平总动量守恒，碰撞通常损失机械能。',['各车动量','总动能','水平总动量','各车速度']]);
reviewLesson('physics-field',['concept'],['静电场中正试探电荷所受电场力的方向怎样确定？','与该点的电场强度方向相同。','负电荷所受电场力方向相反。'],['匀强电场向右，一个电子静止释放瞬间的加速度方向是？','A','电子带负电，所受电场力朝左。',['向左','向右','向上','无法判断']]);
reviewLesson('physics-magnetism',['principles'],['电荷只在磁场中受洛伦兹力时，磁力是否做功？','不做功。','磁力始终垂直速度，可以改变速度方向，不能改变速率。'],['带电粒子以非零速度平行于匀强磁场进入，忽略其他力。运动情况如何？','B','v 与 B 平行，v×B 为 0，保持原运动状态。',['匀速圆周运动','匀速直线运动','匀加速直线运动','立即停止']]);
reviewLesson('physics-induction',['principles'],['楞次定律中，感应电流的磁场阻碍什么？','阻碍引起感应电流的磁通量变化。','先判断原磁通量方向和增减，再用右手定则判断电流。'],['闭合线圈中穿过的磁通量恒定。线圈中的感应电动势是多少？','C','法拉第电磁感应定律取决于磁通量对时间的变化率。',['与磁通量成正比','一定非零','零','与线圈电阻成正比']]);
reviewLesson('physics-wave',['structure'],['写出波长 λ、频率 f、波速 v 的关系。','v = λf。','波源频率决定稳态波的频率；跨介质时波速可能改变。'],['波长 2 m、频率 3 Hz 的波在介质中的传播速度为？','D','由 v = λf 得到 6 m/s。',['1.5 m/s','2 m/s','3 m/s','6 m/s']]);

reviewLesson('biology-cell-basic',['concept'],['植物细胞中与光合作用直接相关的细胞器是什么？','叶绿体。','具有叶绿体的细胞可利用光能合成有机物。'],['根尖多数细胞通常不含哪种细胞器？','D','一般的地下根尖细胞不进行光合作用。',['线粒体','核糖体','高尔基体','叶绿体']]);
reviewLesson('biology-ecosystem-basic',['concept'],['举一个生态系统中的生产者。','例如能进行光合作用的草。','生产者可用无机物合成有机物，为食物链提供物质和能量来源。'],['草→兔→狐这条食物链中，初级消费者是谁？','B','兔直接摄食生产者。',['草','兔','狐','分解者']]);
reviewLesson('biology-cell',['structure'],['被动运输中的协助扩散与自由扩散有哪些共同点？','都不需要细胞直接消耗能量，都沿相应的浓度或电化学梯度进行。','协助扩散依赖膜转运蛋白。'],['哪种跨膜方式需要膜蛋白但可沿梯度进行？','B','协助扩散借助通道或载体沿梯度运输。',['自由扩散','协助扩散','主动运输','胞吞']]);
reviewLesson('biology-metabolism',['principles'],['有氧呼吸和无氧呼吸的第一阶段都在哪里进行？','细胞质基质。','此阶段葡萄糖经糖酵解形成丙酮酸。'],['在真核细胞有氧呼吸中，消耗 O₂ 的主要部位是？','D','电子传递链位于线粒体内膜，O₂ 是末端电子受体。',['细胞质基质','线粒体外膜','细胞核','线粒体内膜']]);
reviewLesson('biology-genetics',['principles'],['一对等位基因在何时随同源染色体分离？','减数第一次分裂后期。','正常减数分裂时，同源染色体分配到不同细胞。'],['Aa × Aa，完全显性且各基因型成活率相同，子代隐性表型的概率是？','A','基因型比为 1 AA∶2 Aa∶1 aa。',['1/4','1/3','1/2','3/4']]);
reviewLesson('biology-variation',['concept'],['种群发生进化的一个直接标志是什么？','等位基因频率在世代间发生变化。','个体表型发生非遗传变化，未必意味着种群进化。'],['哪种情况直接表明种群在遗传层面发生了变化？','C','跨世代的等位基因频率差异直接体现了种群遗传组成的变化。',['气温改变','单个个体身高增加','某等位基因频率跨代改变','栖息地面积增加']]);
reviewLesson('biology-homeostasis',['principles'],['血糖升高时，正常机体主要增加分泌哪种降低血糖的激素？','胰岛素。','胰岛 β 细胞分泌胰岛素，促进组织摄取并利用或储存葡萄糖。'],['体温偏高时，哪种反应有利于散热？','D','出汗并蒸发带走热量。',['骨骼肌战栗','增加代谢产热','皮肤血管收缩','增加汗液分泌']]);
reviewLesson('biology-plants',['concept'],['什么现象说明单侧光可引起幼苗向光性？','幼苗的茎向光源一侧弯曲。','可与其他条件相同、均匀光照的一组对照。'],['在经典胚芽鞘实验中，用不透光的帽罩住哪个部位，单侧光下通常不再出现向光弯曲？','A','胚芽鞘尖端负责感受单侧光，遮光使该部位不能感受单侧刺激。',['胚芽鞘尖端','花瓣','成熟导管','根毛']]);
reviewLesson('biology-ecosystem',['concept'],['生态系统中的能量沿营养级流动通常有什么特点？','单向流动、逐级递减。','高营养级只同化到上一营养级能量的一部分。'],['在食物链中，哪个环节直接将太阳能转化为化学能？','B','绿色植物等初级生产者通过光合作用固定光能。',['初级消费者','光合生产者','次级消费者','所有分解者']]);

chemCard('chinese-information','chinese-2025-03a',3,['examWritten','steps'],'补出种植地位的高低要求，答案不超过 10 字。','地势比平地稍高。','先从“无积水之患”确认题目问地势高低，再对应原文“必较平地为高”。',[],'改编自 2025 年高考语文新课标Ⅰ卷 · 第 3 题第一空','《种植入门问答》谈到，花木喜干喜湿各有不同，但大多无法长期泡在水里，选地既要考虑方向，也要考虑雨后是否积水。');
chemCard('math-conic','math-2025-03',3,['examChoice','steps'],'若双曲线 C 的虚轴长为实轴长的 √7 倍，则 C 的离心率为？','D','b/a = √7，c² = a² + b²，所以 e = c/a = √8 = 2√2。',['√2','2','√7','2√2'],'2025 年高考数学新课标Ⅰ卷 · 第 3 题');
chemCard('math-conic','math-2025-03a',3,['examWritten'],'设双曲线的实轴长为 2a、虚轴长为 2b，写出离心率 e 关于 b/a 的表达式。','e = √(1 + (b/a)²)。','c² = a² + b²，两侧除以 a²，取正平方根。',[],'拆解自 2025 年高考数学新课标Ⅰ卷 · 第 3 题','原题给出虚轴长是实轴长的 √7 倍，要求离心率。本小问只求通用表达式。');
chemCard('english-inference','english-2025-23',3,['examChoice','steps'],'What does Wipke suggest regarding energy transition?','B','“Speed up the development of green energy” 与 “putting more effort into renewables” 意思对应。',['Limiting fuel consumption.','Putting more effort into renewables.','Improving energy efficiency.','Making electricity more affordable.'],'改编自 2025 年高考英语新课标Ⅰ卷 · 第 23 题','The passage says that demand for electricity could more than double by 2050. Wipke says we need to speed up the development of green energy, which will all be used.');
chemCard('physics-wave','physics-2025-02',3,['examChoice','steps'],'关于这列机械波，下列说法正确的是？','D','标记物原来静止，波传到后开始运动，说明波可以传递能量。介质的振动速度与波的传播速度是不同的量。',['弹簧上形成横波','推拉的周期越小，波长越长','标记物振动的速度等于波速','标记物由静止开始振动说明机械波能传递能量'],'改编自 2025 年安徽高考物理 · 第 2 题','在光滑水平面上沿长弹簧的轴线作周期性推拉，形成疏密相间的波。观测弹簧上的标记物。');
chemCard('physics-wave','physics-2025-02a',3,['examWritten'],'沿弹簧轴向推拉形成的是横波还是纵波？写出判断依据。','纵波。弹簧质点的振动方向与波的传播方向平行。','判断横波与纵波要比较振动和传播这两个方向。',[],'拆解自 2025 年安徽高考物理 · 第 2 题','在光滑水平面上沿长弹簧的轴线作周期性推拉，形成疏密相间的波。');
chemCard('biology-metabolism','biology-2025-02',3,['examChoice','steps'],'关于探究光照强度对光合作用强度的影响，下列叙述错误的是？','C','光照时只测 O₂ 浓度变化得到净光合速率。求总光合速率还需考虑呼吸耗氧。',['打出叶圆片时应避开大的叶脉','可调节 LED 灯与烧杯之间的距离形成对照','光照时只监测 O₂ 浓度变化就可求出实际光合速率','同一烧杯的叶圆片浮起快慢不同，可能是受光不同'],'改编自 2025 年安徽高考生物 · 第 2 题','叶圆片抽去内部空气后沉入液体。光照下一部分叶圆片因氧气积累而上浮。');
chemCard('biology-metabolism','biology-2025-02a',3,['examWritten'],'光下叶片 O₂ 净释放速率为 X，若同条件下呼吸耗氧速率为 R，总光合放氧速率如何表示？','X + R。','净放氧 = 光合放氧 − 呼吸耗氧，故需加回耗氧量。',[],'拆解自 2025 年安徽高考生物 · 第 2 题','题目考查叶圆片光合实验。另给出了可用于折算的叶片呼吸耗氧速率。');
for(const card of chemistryBank)chemistryCards.set(card.id,card);
