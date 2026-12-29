// Answers typed the way real people type them. The lists must accept them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseBank, matchAnswer, cluster } from '../src/match.js';
const bank = parseBank(readFileSync(new URL('../src/bank.txt', import.meta.url), 'utf8'));
const H = {
  'Shah Rukh Khan film': 'ddlj;k3g;kuch kuch;chennai exprss;chak de;pathan;om shanti om;dil to pagal hai;swadesh;main hu na;asoka;kal ho na ho;mnik',
  'Salman Khan film': 'dabang;bajrangi;tiger;kick;hum aapke;tere naam;wanted;bodyguard;judwaa;sultan;maine pyar kiya;ek tha tiger;andaz apna apna',
  'Aamir Khan film': '3 idiots;three idiots;tzp;lagaan;pk;ghajini;dangal;rdb;rang de;dil chahta hai;tare zameen par;fanaa;laal singh',
  'Akshay Kumar film': 'hera pheri;phir hera pheri;welcome;bhool bhulaiya;airlift;padman;toilet;singh is king;rowdy rathore;khiladi;housefull;garam masala;omg',
  'Bollywood villain character': 'gabbar;mogambo;kancha;shakaal;crime master gogo;khilji;ballu;langda tyagi;dr dang;lion',
  'Bollywood singer': 'arijit;lata;kishore;sonu nigam;shreya;kk;atif;neha kakkar;badshah;udit;kumar sanu;rafi;jubin;armaan malik;asha',
  "men's cricketer": 'virat;rohit;dhoni;sachin;bumra;pant;jadeja;yuvi;sehwag;kapil dev;dravid;kl rahul;gill;surya;hardik;zaheer;irfan pathan;ganguly;siraj',
  'IPL team': 'csk;mi;rcb;kkr;srh;gt;lsg;pbks;punjab;dc;delhi daredevils;rr;pune warriors;deccan chargers;kochi',
  'cricket shot': 'cover drive;sweep;helicopter;pull;hook;scoop;upper cut;straight drive;square cut;reverse sweep;dilscoop;flick',
  'Indian sweet': 'gulab jamun;jalebi;rasgulla;laddu;kaju katli;barfi;gajar halwa;rasmalai;soan papdi;mysore pak;peda;imarti;kheer;ladoo',
  'street food': 'pani puri;golgappe;vada pav;samosa;momos;chaat;pav bhaji;chole bhature;bhel;dabeli;kathi roll;aloo tikki;dosa;egg roll',
  'chakna': 'peanuts;chips;mungfali;masala papad;paneer tikka;chicken 65;namkeen;chana;kurkure;sev;tandoori chicken;lays;kebab;haldiram',
  'you drink in India': 'chai;lassi;nimbu pani;coke;thums up;chaas;coffee;whisky;beer;old monk;jaljeera;sharbat;rooh afza;sugarcane juice;ganne ka ras;water;frooti',
  'Indian city': 'mumbai;delhi;blr;bangalore;bombay;pune;kochi;cochin;trivandrum;chennai;hyderabad;gurgaon;noida;vizag;indore;jaipur;kozhikode;calicut;thrissur',
  'hill station': 'manali;shimla;munnar;ooty;kodaikanal;mussorie;darjeeling;lonavala;wayanad;coorg;nainital;kasol;gulmarg;mcleodganj;vagamon',
  'river in India': 'ganga;yamuna;brahmaputra;kaveri;cauvery;godavari;narmada;krishna;periyar;tapi;sutlej;beas;jhelum;mahanadi',
  'state or union': 'kerala;up;mp;goa;tamilnadu;karnataka;delhi;j&k;kashmir;ladakh;pondicherry;ap;sikim;uttrakhand;orissa',
  'Hindi TV serial': 'taarak mehta;tmkoc;kyunki saas;cid;sarabhai;ramayan;mahabharat;balika vadhu;shaktimaan;hum paanch;anupama;naagin;kasauti;yeh rishta',
  "kids' show": 'doraemon;shinchan;tom and jerry;pokemon;ben 10;chota bheem;noddy;power rangers;motu patlu;scooby doo;oswald;beyblade;heidi;ninja hattori;dragon ball z;pingu',
  'Indian kitchen': 'tawa;cooker;pressure cooker;belan;masala dabba;kadhai;mixer;gas;spoon;knife;fridge;chimta;plate;haldi;lighter;mixie',
  'game Indian kids': 'kho kho;kabaddi;gilli danda;hide and seek;chupan chupai;cricket;ludo;carrom;lagori;pitthu;marbles;kanche;stapu;chor police;uno;antakshari;langdi',
  'Indian festival': 'diwali;holi;onam;pongal;eid;christmas;ganesh chaturthi;navratri;durga puja;rakhi;raksha bandhan;vishu;lohri;baisakhi;dussera;bihu;janmashtmi',
  'Indian wedding': 'dj;band;baraat;mehendi;uncle dancing;paneer;flowers;photographer;drunk uncle;ghodi;pandit;gifts;envelope;sangeet;shoes;mandap;aunties;drone;gold',
  'Indian brand': 'tata;amul;reliance;parle;bajaj;titan;boat;zomato;fevicol;mahindra;dabur;patanjali;haldiram;raymond;bata;jio;ola;britannia;mamaearth',
  'Indian road': 'cow;pothole;auto;traffic;dog;traffic police;speed breaker;toll;paan stains;garbage;truck;bike;beggar;hoarding;rickshaw;tempo',
  'app or website': 'whatsapp;insta;zomato;swiggy;gpay;phonepe;paytm;youtube;flipkart;amazon;ola;uber;irctc;blinkit;zepto;hotstar;fb;twitter;meesho;bookmyshow;cred',
  'politician': 'modi;rahul gandhi;amit shah;kejriwal;nehru;indira;vajpayee;yogi;mamta;manmohan singh;lalu;shashi tharoor;sonia;pinarayi vijayan;ambedkar',
  "isn't a cricketer": 'neeraj chopra;pv sindhu;saina;sania mirza;mary kom;milkha singh;chhetri;abhinav bindra;vishy anand;leander paes;gukesh;vijender;pt usha;dhyan chand;sreejesh',
  'midnight on New Year': 'kiss;hug;happy new year;countdown;fireworks;drink;party;dance;call mom;cheers;cake;scream;crackers;selfie;whatsapp;sleep;resolution;champagne',
  'Bollywood actress': 'deepika;alia;katrina;kareena;priyanka;aishwarya;kajol;madhuri;sridevi;anushka;shraddha;kiara;rani;preity;juhi;vidya balan;hema malini;kriti',
  'party or dance song': 'badtameez dil;kala chashma;london thumakda;lungi dance;munni badnam;sheila;gallan goodiyan;chaiya chaiya;naatu naatu;abhi toh party;nagin;desi girl;kajra re;dard e disco;ghungroo',
  'Hindi love song': 'tum hi ho;kesariya;pehla nasha;raabta;channa mereya;tujhe dekha to;janam janam;gerua;kal ho na ho;tera ban jaunga;tum se hi;agar tum saath ho',
  'Mahabharata': 'arjun;krishna;bheem;karna;draupadi;duryodhan;shakuni;bhishma;yudhishthir;abhimanyu;kunti;drona;gandhari;eklavya;nakul;ashwathama;vidur',
  'Ramayana': 'ram;sita;laxman;hanuman;ravan;kaikeyi;kumbhkaran;meghnad;jatayu;sugriv;bali;vibhishan;shurpanakha;bharat;dashrath;angad;luv;manthara',
  'freedom fighter': 'gandhi;bhagat singh;bose;netaji;nehru;patel;azad;rani lakshmi bai;tilak;mangal pandey;sarojini naidu;lala lajpat rai;rajguru;savarkar',
  'fruit you get': 'mango;apple;banana;guava;jackfruit;chikoo;litchi;papaya;sitaphal;custard apple;pineapple;grapes;orange;watermelon;jamun;pomegranate;dragon fruit;kiwi',
  'order at a bar': 'beer;kingfisher;whisky;lit;long island;old monk;vodka;rum and coke;tequila;peanuts;mojito;breezer;gin;jagerbomb;fries;wine;water;budweiser',
  'Hollywood film': 'titanic;avatar;avengers;harry potter;fast and furious;jurassic park;spiderman;inception;home alone;iron man;endgame;mission impossible;batman;hangover;final destination;interstellar',
  'Bollywood actor': 'srk;salman;aamir;akshay;ranbir;ranveer;hrithik;big b;amitabh;ajay devgan;shahid;varun;saif;nawazuddin;irfan khan;pankaj tripathi;govinda;sunny deol;vicky kaushal;ayushman',
  'Bollywood dialogue': 'kitne aadmi the;mogambo khush hua;rishte mein to hum;how\'s the josh;pushpa i hate tears;mere paas maa hai;don ko pakadna;tareekh pe tareekh;babumoshai;all is well;bade bade deshon mein',
  'Indian web series': 'mirzapur;sacred games;family man;panchayat;scam 1992;kota factory;paatal lok;delhi crime;aspirants;made in heaven;farzi;asur;tvf pitchers;little things;gullak',
  'eat for breakfast': 'poha;idli;dosa;paratha;upma;bread omelette;puttu;appam;maggi;cornflakes;puri bhaji;chole bhature;toast;oats;eggs;vada',
  'rice dish': 'biryani;pulao;curd rice;lemon rice;khichdi;fried rice;jeera rice;rajma chawal;dal chawal;bisi bele bath;kheer;pongal;puliyogare',
  'spice or masala': 'haldi;jeera;garam masala;elaichi;mirchi;dhania;laung;cinnamon;hing;turmeric;cardamom;black pepper;kesar;chaat masala;rai;ajwain',
  'chocolate or toffee': 'parle g;dairy milk;5 star;oreo;kitkat;munch;melody;alpenliebe;mango bite;good day;marie gold;kismi;hide and seek;pulse;eclairs;bourbon;perk;jim jam',
  'relative in Hindi': 'mama;chacha;bua;mausi;nani;dadi;jija;bhabhi;saala;devar;fufa;tau;amma;chettan;saas;samdhi;mami',
  'excuse for being late': 'traffic;alarm nahi baja;fever;headache;bike puncture;dadi died;rain;overslept;stomach upset;metro late;tyre puncture;doctor;loose motion',
  'superhero': 'spiderman;batman;ironman;superman;shaktimaan;krrish;hulk;thor;deadpool;wonder woman;captain america;wolverine;chota bheem;flash;minnal murali;black panther;ra one',
  'video game': 'pubg;bgmi;gta;gta vice city;mario;cod;freefire;candy crush;contra;minecraft;fifa;temple run;subway surfers;counter strike;clash of clans;valorant;ludo king;roadrash',
  'footballer or football club': 'messi;ronaldo;cr7;neymar;man u;manchester united;barca;real madrid;mbappe;chhetri;kerala blasters;liverpool;arsenal;maradona;pele;haaland;psg;chelsea',
  'country Indians': 'usa;america;canada;dubai;uae;uk;london;australia;thailand;singapore;germany;maldives;bali;switzerland;nepal;vietnam;new zealand;japan;ireland',
};
test('the lists accept what people really type', () => {
  for (const [key, list] of Object.entries(H)) {
    const q = bank.find((x) => x.q.includes(key));
    assert.ok(q, key);
    for (const t of list.split(';')) assert.ok(matchAnswer(q, t), `${q.q}: ${t}`);
  }
});
const same = ['goa;goa trip;Goa!', '7;seven;saat', '😂;😂😂', 'jail;jail', 'my phone;phone', 'lays;lay\'s chips', 'virat kohli;kohli;virat', 'magic masala;lays magic masala', 'traffic;traffic mein tha', 'bhai;my brother;brother', 'sleep;sleep more;so jana', 'butter chicken;butter chickn', 'sharma;sharma ji', 'mom;my mom;maa', 'party;partying;party karna', 'chocolate;choclate ice cream', 'gabbar;gabbar singh', 'lego;lego brick', 'dhoni;msd;ms dhoni', 'hangover;the hangover', 'fly;flying;to fly', 'charger;phone charger', 'invisible;invisibility', 'sunday;sundays', 'maggie;maggi', '100;hundred', 'biscuit;biscuits', 'hyderabad;hyd', 'rum;old monk rum'];
const differ = ['lucknow;delhi', 'red;pink', '7;17', '1;10', 'virat;rohit', 'maths;physics', '😂;😭', 'salt;sugar', 'mom;dad'];
test('Ulta Hatke groups answers that mean the same', () => {
  const groups = (l) => cluster(l.map((text, pid) => ({ pid, text })));
  for (const g of same) for (const l of [g.split(';'), g.split(';').reverse()]) assert.equal(groups(l).length, 1, g);
  for (const g of differ) assert.equal(groups(g.split(';')).length, 2, g);
});
