/**
 * Daily short videos (TikTok, Reels, Shorts): sample data. Generated from
 * data/names.json and the SSA files (US ranks 2016-2025) by a one-off script;
 * meanings are the first sentence of the app's meaning. Don't invent figures.
 */
import type { AdName } from '../names';

export type ShortName = AdName & { phonetic: string };

export const SHORT_NAMES = {
  "sadie": {
    "name": "Sadie",
    "gender": "female",
    "origin": "Hebrew",
    "rank": 50,
    "meaning": "A pet form of Sarah, from the Hebrew for 'princess'.",
    "tenYearRanks": [
      60,
      71,
      87,
      87,
      78,
      78,
      68,
      59,
      57,
      50
    ],
    "phonetic": "SAY-dee"
  },
  "noa": {
    "name": "Noa",
    "gender": "neutral",
    "origin": "Hebrew",
    "rank": 226,
    "meaning": "A Hebrew name meaning 'movement'.",
    "tenYearRanks": [
      725,
      727,
      656,
      566,
      465,
      329,
      298,
      298,
      253,
      226
    ],
    "phonetic": "NOH-ah"
  },
  "theodore": {
    "name": "Theodore",
    "gender": "male",
    "origin": "Greek",
    "rank": 4,
    "meaning": "From the Greek for 'gift of God'.",
    "tenYearRanks": [
      83,
      61,
      44,
      36,
      23,
      10,
      10,
      7,
      4,
      4
    ],
    "phonetic": "THEE-oh-dor"
  },
  "margot": {
    "name": "Margot",
    "gender": "female",
    "origin": "French",
    "rank": 102,
    "meaning": "A French pet form of Margaret, from the Greek for 'pearl'.",
    "tenYearRanks": [
      433,
      363,
      358,
      306,
      234,
      194,
      193,
      148,
      127,
      102
    ],
    "phonetic": "MAR-goh"
  },
  "arlo": {
    "name": "Arlo",
    "gender": "male",
    "origin": "English",
    "rank": 148,
    "meaning": "A name of uncertain origin.",
    "tenYearRanks": [
      349,
      316,
      277,
      271,
      220,
      190,
      169,
      158,
      146,
      148
    ],
    "phonetic": "AR-loh"
  },
  "eloise": {
    "name": "Eloise",
    "gender": "female",
    "origin": "French",
    "rank": 49,
    "meaning": "From the Old French Héloïse, probably from the Germanic Helewidis, from 'heil' (healthy, whole) and 'wid' (wide).",
    "tenYearRanks": [
      208,
      190,
      166,
      149,
      137,
      109,
      86,
      81,
      64,
      49
    ],
    "phonetic": "EL-oh-eez"
  },
  "silas": {
    "name": "Silas",
    "gender": "male",
    "origin": "Latin",
    "rank": 71,
    "meaning": "A short form of Silvanus, from the Latin 'silva', meaning 'wood' or 'forest'.",
    "tenYearRanks": [
      119,
      120,
      110,
      105,
      100,
      91,
      88,
      81,
      81,
      71
    ],
    "phonetic": "SY-lus"
  },
  "juniper": {
    "name": "Juniper",
    "gender": "female",
    "origin": "Latin",
    "rank": 100,
    "meaning": "From the evergreen shrub, whose Latin name is 'juniperus'.",
    "tenYearRanks": [
      349,
      310,
      281,
      193,
      171,
      137,
      113,
      113,
      111,
      100
    ],
    "phonetic": "JOO-nih-per"
  },
  "saoirse": {
    "name": "Saoirse",
    "gender": "female",
    "origin": "Irish",
    "rank": 1086,
    "meaning": "The Irish word for 'freedom'.",
    "tenYearRanks": [
      970,
      962,
      821,
      819,
      735,
      812,
      898,
      959,
      1031,
      1086
    ],
    "phonetic": "SUR-sha"
  },
  "niamh": {
    "name": "Niamh",
    "gender": "female",
    "origin": "Irish",
    "rank": 0,
    "meaning": "An Irish name meaning bright or radiant, borne by the goddess Niamh of the Golden Hair in Irish legend.",
    "tenYearRanks": [
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0
    ],
    "phonetic": "NEEV"
  },
  "caoimhe": {
    "name": "Caoimhe",
    "gender": "female",
    "origin": "Irish",
    "rank": 0,
    "meaning": "From the Irish 'caomh', meaning gentle, beautiful or precious.",
    "tenYearRanks": [
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0
    ],
    "phonetic": "KEE-vah"
  },
  "siobhan": {
    "name": "Siobhan",
    "gender": "female",
    "origin": "Irish",
    "rank": 1968,
    "meaning": "The Irish form of the French Jehanne, a form of Joan, from the Hebrew for 'God is gracious'.",
    "tenYearRanks": [
      2860,
      3342,
      3011,
      2902,
      2513,
      1964,
      2207,
      1942,
      1902,
      1968
    ],
    "phonetic": "shih-VAWN"
  },
  "aoife": {
    "name": "Aoife",
    "gender": "female",
    "origin": "Irish",
    "rank": 1987,
    "meaning": "An Irish name, probably from 'aoibh', meaning 'beauty'.",
    "tenYearRanks": [
      1930,
      1875,
      1746,
      1986,
      1817,
      1861,
      1783,
      2101,
      2123,
      1987
    ],
    "phonetic": "EE-fah"
  },
  "hazel": {
    "name": "Hazel",
    "gender": "female",
    "origin": "English",
    "rank": 21,
    "meaning": "From the hazel tree.",
    "tenYearRanks": [
      52,
      43,
      42,
      33,
      31,
      28,
      27,
      18,
      19,
      21
    ],
    "phonetic": "HAY-zul"
  },
  "ivy": {
    "name": "Ivy",
    "gender": "female",
    "origin": "English",
    "rank": 39,
    "meaning": "From the climbing evergreen plant.",
    "tenYearRanks": [
      112,
      108,
      86,
      68,
      57,
      49,
      41,
      38,
      36,
      39
    ],
    "phonetic": "EYE-vee"
  },
  "clara": {
    "name": "Clara",
    "gender": "female",
    "origin": "Latin",
    "rank": 63,
    "meaning": "From the Latin 'clarus', meaning 'clear', 'bright' or 'famous'.",
    "tenYearRanks": [
      100,
      95,
      103,
      95,
      103,
      101,
      110,
      98,
      78,
      63
    ],
    "phonetic": "KLAIR-ah"
  },
  "isla": {
    "name": "Isla",
    "gender": "female",
    "origin": "Scottish",
    "rank": 28,
    "meaning": "From the Scottish island of Islay and the River Isla.",
    "tenYearRanks": [
      127,
      103,
      82,
      57,
      44,
      34,
      36,
      33,
      35,
      28
    ],
    "phonetic": "EYE-lah"
  },
  "henry": {
    "name": "Henry",
    "gender": "male",
    "origin": "English",
    "rank": 5,
    "meaning": "From the Germanic Heimrich, meaning 'ruler of the home'.",
    "tenYearRanks": [
      22,
      19,
      16,
      13,
      9,
      9,
      7,
      8,
      6,
      5
    ],
    "phonetic": "HEN-ree"
  },
  "miles": {
    "name": "Miles",
    "gender": "male",
    "origin": "Latin",
    "rank": 44,
    "meaning": "Of uncertain origin: possibly from the Latin 'miles' ('soldier') or from the Germanic Milo, perhaps meaning 'gracious' or 'merciful'.",
    "tenYearRanks": [
      105,
      110,
      98,
      75,
      59,
      55,
      56,
      43,
      37,
      44
    ],
    "phonetic": "MYLZ"
  },
  "elliott": {
    "name": "Elliott",
    "gender": "neutral",
    "origin": "French",
    "rank": 160,
    "meaning": "A surname that comes, through Old French, from a medieval form of Elijah, meaning 'my God is Yahweh'.",
    "tenYearRanks": [
      192,
      160,
      168,
      161,
      158,
      169,
      168,
      168,
      163,
      160
    ],
    "phonetic": "EH-lee-ut"
  },
  "colette": {
    "name": "Colette",
    "gender": "female",
    "origin": "French",
    "rank": 316,
    "meaning": "A French pet form of Nicole, from the Greek for 'victory of the people'.",
    "tenYearRanks": [
      470,
      530,
      535,
      497,
      532,
      456,
      450,
      442,
      401,
      316
    ],
    "phonetic": "koh-LET"
  },
  "sage": {
    "name": "Sage",
    "gender": "neutral",
    "origin": "Latin",
    "rank": 160,
    "meaning": "From the herb, whose name comes through Old French 'sauge' from the Latin 'salvia' (from 'salvus', 'healthy').",
    "tenYearRanks": [
      353,
      312,
      305,
      279,
      223,
      177,
      143,
      143,
      146,
      160
    ],
    "phonetic": "SAYJ"
  },
  "madison": {
    "name": "Madison",
    "gender": "female",
    "origin": "English",
    "rank": 40,
    "meaning": "An English surname meaning 'son of Maud' or 'son of Matthew'.",
    "tenYearRanks": [
      15,
      17,
      22,
      26,
      23,
      29,
      34,
      37,
      45,
      40
    ],
    "phonetic": "MAD-ih-son"
  },
  "nora": {
    "name": "Nora",
    "gender": "female",
    "origin": "Irish",
    "rank": 20,
    "meaning": "A short form of Honora, from the Latin for 'honour', and of Eleanor.",
    "tenYearRanks": [
      36,
      29,
      30,
      29,
      30,
      27,
      28,
      24,
      22,
      20
    ],
    "phonetic": "NOR-ah"
  },
  "harper": {
    "name": "Harper",
    "gender": "female",
    "origin": "English",
    "rank": 16,
    "meaning": "An English surname for someone who played the harp.",
    "tenYearRanks": [
      11,
      11,
      9,
      9,
      10,
      10,
      11,
      11,
      12,
      16
    ],
    "phonetic": "HAR-per"
  },
  "frankie": {
    "name": "Frankie",
    "gender": "neutral",
    "origin": "Latin",
    "rank": 552,
    "meaning": "A pet form of Frank, Francis and Frances.",
    "tenYearRanks": [
      956,
      843,
      807,
      738,
      586,
      590,
      545,
      539,
      590,
      552
    ],
    "phonetic": "FRANK-ee"
  },
  "charlie": {
    "name": "Charlie",
    "gender": "neutral",
    "origin": "English",
    "rank": 133,
    "meaning": "A short form of Charles, from the Germanic 'karl', meaning 'free man'.",
    "tenYearRanks": [
      185,
      155,
      153,
      132,
      122,
      127,
      123,
      125,
      140,
      133
    ],
    "phonetic": "CHAR-lee"
  },
  "quinn": {
    "name": "Quinn",
    "gender": "neutral",
    "origin": "Irish",
    "rank": 97,
    "meaning": "From the Irish surname Ó Cuinn, meaning 'descendant of Conn'.",
    "tenYearRanks": [
      79,
      76,
      85,
      83,
      84,
      81,
      73,
      86,
      96,
      97
    ],
    "phonetic": "KWIN"
  },
  "sawyer": {
    "name": "Sawyer",
    "gender": "neutral",
    "origin": "English",
    "rank": 122,
    "meaning": "An English occupational surname for someone who sawed wood, from the Middle English 'sawyer'.",
    "tenYearRanks": [
      97,
      95,
      99,
      106,
      116,
      114,
      131,
      127,
      131,
      122
    ],
    "phonetic": "SAW-yer"
  },
  "maeve": {
    "name": "Maeve",
    "gender": "female",
    "origin": "Irish",
    "rank": 76,
    "meaning": "The English form of the Irish Meadhbh, often explained as 'she who intoxicates'.",
    "tenYearRanks": [
      406,
      360,
      334,
      244,
      173,
      124,
      103,
      73,
      75,
      76
    ],
    "phonetic": "MAYV"
  },
  "louis": {
    "name": "Louis",
    "gender": "male",
    "origin": "French",
    "rank": 249,
    "meaning": "From the Old French 'Loïs' and the Frankish 'Chlodowig' (Clovis), from words meaning 'famous' and 'warrior'.",
    "tenYearRanks": [
      290,
      277,
      260,
      249,
      260,
      251,
      245,
      238,
      236,
      249
    ],
    "phonetic": "LOO-ee (English) or loo-EE (French)"
  },
  "mae": {
    "name": "Mae",
    "gender": "female",
    "origin": "English",
    "rank": 501,
    "meaning": "A spelling of May, a pet form of Mary and Margaret.",
    "tenYearRanks": [
      579,
      640,
      553,
      549,
      574,
      504,
      511,
      506,
      529,
      501
    ],
    "phonetic": "MAY"
  },
  "indie": {
    "name": "Indie",
    "gender": "female",
    "origin": "English",
    "rank": 634,
    "meaning": "A modern name, first a nickname for India, Indiana or Indigo and now given on its own.",
    "tenYearRanks": [
      1197,
      1084,
      1030,
      862,
      741,
      675,
      552,
      577,
      653,
      634
    ],
    "phonetic": "IN-dee"
  },
  "archie": {
    "name": "Archie",
    "gender": "male",
    "origin": "English",
    "rank": 301,
    "meaning": "A diminutive of Archibald, from Germanic elements meaning 'truly bold'.",
    "tenYearRanks": [
      1340,
      1163,
      984,
      674,
      468,
      400,
      375,
      347,
      332,
      301
    ],
    "phonetic": "AR-chee"
  },
  "elle": {
    "name": "Elle",
    "gender": "female",
    "origin": "French",
    "rank": 461,
    "meaning": "The French word for 'she'.",
    "tenYearRanks": [
      399,
      375,
      382,
      355,
      370,
      357,
      394,
      441,
      479,
      461
    ],
    "phonetic": "EL"
  },
  "remy": {
    "name": "Remy",
    "gender": "neutral",
    "origin": "French",
    "rank": 408,
    "meaning": "A spelling of the French Rémi, from the Latin 'Remigius', meaning 'oarsman'.",
    "tenYearRanks": [
      471,
      452,
      426,
      416,
      356,
      360,
      356,
      390,
      400,
      408
    ],
    "phonetic": "REM-ee"
  },
  "rowan": {
    "name": "Rowan",
    "gender": "neutral",
    "origin": "Irish",
    "rank": 59,
    "meaning": "From the rowan tree, which has red berries, and from the Irish name Ruadhán, meaning 'little red one'.",
    "tenYearRanks": [
      182,
      140,
      129,
      118,
      113,
      105,
      96,
      76,
      71,
      59
    ],
    "phonetic": "ROH-an"
  },
  "noah": {
    "name": "Noah",
    "gender": "male",
    "origin": "Hebrew",
    "rank": 2,
    "meaning": "From the Hebrew for 'rest'.",
    "tenYearRanks": [
      1,
      2,
      2,
      2,
      2,
      2,
      2,
      2,
      2,
      2
    ],
    "phonetic": "NO-ah"
  },
  "arthur": {
    "name": "Arthur",
    "gender": "male",
    "origin": "Celtic",
    "rank": 87,
    "meaning": "A Celtic name of uncertain origin, often linked to a word for 'bear'.",
    "tenYearRanks": [
      273,
      245,
      229,
      177,
      163,
      155,
      140,
      130,
      105,
      87
    ],
    "phonetic": "AR-ther"
  },
  "noelle": {
    "name": "Noelle",
    "gender": "female",
    "origin": "French",
    "rank": 202,
    "meaning": "The feminine form of Noel, from the French word for Christmas.",
    "tenYearRanks": [
      249,
      238,
      229,
      221,
      210,
      202,
      211,
      206,
      213,
      202
    ],
    "phonetic": "noh-EL"
  },
  "holly": {
    "name": "Holly",
    "gender": "female",
    "origin": "English",
    "rank": 416,
    "meaning": "From the holly tree, which has red berries in winter.",
    "tenYearRanks": [
      527,
      493,
      513,
      482,
      479,
      467,
      458,
      451,
      420,
      416
    ],
    "phonetic": "HOL-ee"
  },
  "winter": {
    "name": "Winter",
    "gender": "female",
    "origin": "English",
    "rank": 426,
    "meaning": "From the season.",
    "tenYearRanks": [
      504,
      446,
      388,
      325,
      315,
      322,
      306,
      369,
      385,
      426
    ],
    "phonetic": "WIN-ter"
  },
  "gabriel": {
    "name": "Gabriel",
    "gender": "male",
    "origin": "Hebrew",
    "rank": 37,
    "meaning": "From the Hebrew for 'God is my strength'.",
    "tenYearRanks": [
      25,
      31,
      35,
      37,
      38,
      38,
      36,
      38,
      43,
      37
    ],
    "phonetic": "GAY-bree-ul"
  },
  "noel": {
    "name": "Noel",
    "gender": "neutral",
    "origin": "French",
    "rank": 478,
    "meaning": "From the French word for Christmas, which comes from the Latin for 'birth'.",
    "tenYearRanks": [
      381,
      386,
      406,
      395,
      417,
      398,
      425,
      451,
      434,
      478
    ],
    "phonetic": "NOH-el"
  },
  "evangeline": {
    "name": "Evangeline",
    "gender": "female",
    "origin": "Greek",
    "rank": 147,
    "meaning": "From the Greek 'euangelion', meaning 'good news', from 'eu' (good) and 'angelos' (messenger).",
    "tenYearRanks": [
      241,
      267,
      276,
      270,
      258,
      236,
      266,
      212,
      173,
      147
    ],
    "phonetic": "eh-VAN-jeh-leen"
  },
  "emma": {
    "name": "Emma",
    "gender": "female",
    "origin": "Germanic",
    "rank": 3,
    "meaning": "From the Germanic 'ermen', meaning 'whole' or 'universal'.",
    "tenYearRanks": [
      1,
      1,
      1,
      2,
      2,
      2,
      2,
      2,
      2,
      3
    ],
    "phonetic": "EM-ah"
  },
  "evelyn": {
    "name": "Evelyn",
    "gender": "female",
    "origin": "English",
    "rank": 8,
    "meaning": "From an English surname based on the medieval girls' name Aveline, whose meaning is uncertain.",
    "tenYearRanks": [
      12,
      9,
      10,
      10,
      9,
      9,
      9,
      9,
      8,
      8
    ],
    "phonetic": "EV-eh-lin"
  },
  "eleanor": {
    "name": "Eleanor",
    "gender": "female",
    "origin": "French",
    "rank": 12,
    "meaning": "From the Old French form of an Occitan name, Aliénor.",
    "tenYearRanks": [
      41,
      36,
      32,
      27,
      22,
      15,
      16,
      14,
      14,
      12
    ],
    "phonetic": "EL-eh-nor"
  },
  "leo": {
    "name": "Leo",
    "gender": "male",
    "origin": "Latin",
    "rank": 19,
    "meaning": "The Latin word for 'lion'.",
    "tenYearRanks": [
      74,
      62,
      50,
      40,
      36,
      31,
      22,
      18,
      24,
      19
    ],
    "phonetic": "LEE-oh"
  },
  "maisie": {
    "name": "Maisie",
    "gender": "female",
    "origin": "Scottish",
    "rank": 233,
    "meaning": "A Scottish pet form of Margaret, from the Greek for 'pearl'.",
    "tenYearRanks": [
      574,
      525,
      496,
      346,
      412,
      406,
      347,
      293,
      256,
      233
    ],
    "phonetic": "MAY-zee"
  },
  "emerson": {
    "name": "Emerson",
    "gender": "neutral",
    "origin": "English",
    "rank": 122,
    "meaning": "An English surname meaning 'son of Emery'.",
    "tenYearRanks": [
      161,
      150,
      143,
      152,
      155,
      167,
      169,
      161,
      151,
      122
    ],
    "phonetic": "EM-er-sun"
  },
  "violet": {
    "name": "Violet",
    "gender": "female",
    "origin": "English",
    "rank": 13,
    "meaning": "From the purple flower, whose name comes from the Latin 'viola'.",
    "tenYearRanks": [
      47,
      47,
      43,
      36,
      37,
      36,
      20,
      16,
      15,
      13
    ],
    "phonetic": "VY-oh-let"
  },
  "ellie": {
    "name": "Ellie",
    "gender": "female",
    "origin": "Greek",
    "rank": 24,
    "meaning": "A pet form of Eleanor, Ellen and other names beginning with El.",
    "tenYearRanks": [
      43,
      44,
      36,
      35,
      29,
      30,
      33,
      27,
      21,
      24
    ],
    "phonetic": "EH-lee"
  },
  "norah": {
    "name": "Norah",
    "gender": "female",
    "origin": "Irish",
    "rank": 262,
    "meaning": "A spelling of Nora, a short form of Honora, from the Latin for 'honour', and of Eleanor.",
    "tenYearRanks": [
      154,
      137,
      140,
      144,
      152,
      160,
      192,
      201,
      223,
      262
    ],
    "phonetic": "NOR-ah"
  },
  "freya": {
    "name": "Freya",
    "gender": "female",
    "origin": "Nordic",
    "rank": 176,
    "meaning": "From the Old Norse 'Freyja', meaning 'lady'.",
    "tenYearRanks": [
      329,
      305,
      266,
      199,
      178,
      152,
      129,
      136,
      160,
      176
    ],
    "phonetic": "FRAY-ah"
  },
  "riley": {
    "name": "Riley",
    "gender": "neutral",
    "origin": "Irish",
    "rank": 48,
    "meaning": "From an English place name meaning 'rye clearing', and from the Irish surname O'Reilly.",
    "tenYearRanks": [
      22,
      25,
      28,
      30,
      33,
      37,
      39,
      43,
      42,
      48
    ],
    "phonetic": "RY-lee"
  },
  "stevie": {
    "name": "Stevie",
    "gender": "female",
    "origin": "Greek",
    "rank": 203,
    "meaning": "A pet form of Stephen and Stephanie, from the Greek for 'crown'.",
    "tenYearRanks": [
      829,
      699,
      665,
      524,
      404,
      284,
      264,
      244,
      209,
      203
    ],
    "phonetic": "STEE-vee"
  },
  "florence": {
    "name": "Florence",
    "gender": "female",
    "origin": "Latin",
    "rank": 391,
    "meaning": "From the Latin 'florens', meaning 'flourishing' or 'in bloom'.",
    "tenYearRanks": [
      1056,
      979,
      967,
      937,
      763,
      715,
      623,
      522,
      431,
      391
    ],
    "phonetic": "FLOR-ents"
  },
  "freddie": {
    "name": "Freddie",
    "gender": "male",
    "origin": "Germanic",
    "rank": 1491,
    "meaning": "A short form of Frederick or Frederica, from the Germanic 'frid' (peace) and 'ric' (ruler), meaning 'peaceful ruler'.",
    "tenYearRanks": [
      1802,
      1885,
      1737,
      1614,
      1752,
      2164,
      2007,
      2005,
      1929,
      1491
    ],
    "phonetic": "FRED-ee"
  },
  "poppy": {
    "name": "Poppy",
    "gender": "female",
    "origin": "English",
    "rank": 292,
    "meaning": "From the Old English 'popæg', the red flower.",
    "tenYearRanks": [
      747,
      681,
      586,
      494,
      457,
      400,
      338,
      289,
      337,
      292
    ],
    "phonetic": "POP-ee"
  },
  "lottie": {
    "name": "Lottie",
    "gender": "female",
    "origin": "French",
    "rank": 528,
    "meaning": "A pet form of Charlotte, the feminine form of Charles ('free man').",
    "tenYearRanks": [
      1980,
      2222,
      1846,
      1633,
      1556,
      1093,
      950,
      779,
      676,
      528
    ],
    "phonetic": "LOT-ee"
  },
  "alfie": {
    "name": "Alfie",
    "gender": "male",
    "origin": "English",
    "rank": 1969,
    "meaning": "A diminutive of Alfred, from the Old English Ælfræd ('elf counsel').",
    "tenYearRanks": [
      3245,
      3195,
      3025,
      2681,
      2512,
      2623,
      2331,
      2065,
      1985,
      1969
    ],
    "phonetic": "AL-fee"
  },
  "aurora": {
    "name": "Aurora",
    "gender": "female",
    "origin": "Latin",
    "rank": 15,
    "meaning": "The Latin word for 'dawn'.",
    "tenYearRanks": [
      66,
      51,
      44,
      39,
      35,
      35,
      31,
      22,
      16,
      15
    ],
    "phonetic": "aw-ROAR-ah"
  },
  "nova": {
    "name": "Nova",
    "gender": "female",
    "origin": "Latin",
    "rank": 46,
    "meaning": "From the Latin for 'new'.",
    "tenYearRanks": [
      136,
      94,
      55,
      51,
      38,
      32,
      32,
      35,
      39,
      46
    ],
    "phonetic": "NO-vah"
  },
  "zoe": {
    "name": "Zoe",
    "gender": "female",
    "origin": "Greek",
    "rank": 31,
    "meaning": "From the Greek for 'life'.",
    "tenYearRanks": [
      35,
      41,
      40,
      38,
      40,
      42,
      38,
      36,
      29,
      31
    ],
    "phonetic": "ZOH-ee"
  },
  "hope": {
    "name": "Hope",
    "gender": "female",
    "origin": "English",
    "rank": 352,
    "meaning": "From the English word 'hope'.",
    "tenYearRanks": [
      239,
      250,
      252,
      227,
      203,
      226,
      259,
      303,
      317,
      352
    ],
    "phonetic": "hohp"
  },
  "asa": {
    "name": "Asa",
    "gender": "male",
    "origin": "Hebrew",
    "rank": 483,
    "meaning": "From the Hebrew for 'healer'.",
    "tenYearRanks": [
      517,
      489,
      506,
      505,
      506,
      495,
      450,
      509,
      473,
      483
    ],
    "phonetic": "AY-sah"
  },
  "daisy": {
    "name": "Daisy",
    "gender": "female",
    "origin": "English",
    "rank": 75,
    "meaning": "From the Old English for 'day's eye', because the flower opens in the morning.",
    "tenYearRanks": [
      189,
      170,
      170,
      164,
      143,
      134,
      124,
      110,
      76,
      75
    ],
    "phonetic": "DAY-zee"
  },
  "vivienne": {
    "name": "Vivienne",
    "gender": "female",
    "origin": "French",
    "rank": 172,
    "meaning": "The French feminine form of Vivian, from the Latin 'vivus', meaning 'alive'.",
    "tenYearRanks": [
      246,
      252,
      270,
      300,
      261,
      315,
      305,
      235,
      184,
      172
    ],
    "phonetic": "VIV-ee-en"
  },
  "oliver": {
    "name": "Oliver",
    "gender": "male",
    "origin": "Latin",
    "rank": 3,
    "meaning": "The Norman French form of a Germanic or Norse name, later linked to the Latin for 'olive tree'.",
    "tenYearRanks": [
      12,
      10,
      5,
      3,
      3,
      3,
      3,
      3,
      3,
      3
    ],
    "phonetic": "OL-ih-ver"
  },
  "bennett": {
    "name": "Bennett",
    "gender": "male",
    "origin": "English",
    "rank": 40,
    "meaning": "A medieval English form of Benedict, from the Latin for 'blessed'.",
    "tenYearRanks": [
      140,
      123,
      120,
      108,
      101,
      90,
      83,
      74,
      60,
      40
    ],
    "phonetic": "BEN-et"
  },
  "skylar": {
    "name": "Skylar",
    "gender": "female",
    "origin": "Dutch",
    "rank": 167,
    "meaning": "A modern spelling of the Dutch surname Schuyler, meaning 'scholar'.",
    "tenYearRanks": [
      42,
      48,
      49,
      56,
      64,
      74,
      87,
      107,
      134,
      167
    ],
    "phonetic": "SKY-lar"
  },
  "mia": {
    "name": "Mia",
    "gender": "female",
    "origin": "Nordic",
    "rank": 6,
    "meaning": "A Scandinavian, Dutch and German pet form of Maria.",
    "tenYearRanks": [
      6,
      6,
      7,
      8,
      8,
      8,
      8,
      6,
      5,
      6
    ],
    "phonetic": "MEE-ah"
  },
  "ava": {
    "name": "Ava",
    "gender": "female",
    "origin": "Latin",
    "rank": 11,
    "meaning": "Possibly from the Latin 'avis' ('bird'), or a form of Eve.",
    "tenYearRanks": [
      3,
      3,
      3,
      3,
      3,
      5,
      7,
      8,
      9,
      11
    ],
    "phonetic": "AY-vah"
  },
  "ian": {
    "name": "Ian",
    "gender": "male",
    "origin": "Scottish",
    "rank": 83,
    "meaning": "The Scottish form of John, from the Hebrew for 'God is gracious'.",
    "tenYearRanks": [
      78,
      76,
      79,
      81,
      83,
      81,
      72,
      69,
      75,
      83
    ],
    "phonetic": "EE-an"
  },
  "kai": {
    "name": "Kai",
    "gender": "male",
    "origin": "Hawaiian",
    "rank": 93,
    "meaning": "The Hawaiian word for 'sea'.",
    "tenYearRanks": [
      145,
      126,
      112,
      100,
      93,
      70,
      59,
      61,
      76,
      93
    ],
    "phonetic": "KY"
  },
  "billie": {
    "name": "Billie",
    "gender": "female",
    "origin": "Germanic",
    "rank": 691,
    "meaning": "A pet form of William or Wilhelmina, from the Germanic for 'will' and 'helmet'.",
    "tenYearRanks": [
      2033,
      1780,
      1463,
      1135,
      1009,
      942,
      951,
      865,
      695,
      691
    ],
    "phonetic": "BIL-ee"
  },
  "blaire": {
    "name": "Blaire",
    "gender": "female",
    "origin": "Scottish",
    "rank": 384,
    "meaning": "A feminine spelling variant of Blair, derived from the Scottish Gaelic 'blàr,' meaning 'plain,' 'field,' or 'open land.'",
    "tenYearRanks": [
      949,
      909,
      845,
      731,
      672,
      641,
      561,
      517,
      446,
      384
    ],
    "phonetic": "BLAIR"
  },
  "macie": {
    "name": "Macie",
    "gender": "female",
    "origin": "French",
    "rank": 438,
    "meaning": "Macie is a variant of Macy, with origins in the Old French surname meaning 'Matthew's estate,' ultimately connected to the Hebrew meaning 'gift of God.'",
    "tenYearRanks": [
      468,
      483,
      552,
      479,
      530,
      517,
      537,
      474,
      473,
      438
    ],
    "phonetic": "MAY-see"
  },
  "harley": {
    "name": "Harley",
    "gender": "neutral",
    "origin": "English",
    "rank": 418,
    "meaning": "An English place name and surname, from the Old English for 'hare' or 'rocks' and 'clearing'.",
    "tenYearRanks": [
      224,
      202,
      224,
      273,
      286,
      306,
      330,
      345,
      396,
      418
    ],
    "phonetic": "HAR-lee"
  },
  "ruby": {
    "name": "Ruby",
    "gender": "female",
    "origin": "Latin",
    "rank": 64,
    "meaning": "From the red gemstone, whose name comes from the Latin 'rubeus', meaning 'red'.",
    "tenYearRanks": [
      71,
      79,
      74,
      66,
      74,
      62,
      62,
      65,
      62,
      64
    ],
    "phonetic": "ROO-bee"
  },
  "jett": {
    "name": "Jett",
    "gender": "male",
    "origin": "English",
    "rank": 169,
    "meaning": "From jet, a black stone used in jewellery.",
    "tenYearRanks": [
      314,
      301,
      304,
      286,
      278,
      245,
      210,
      207,
      161,
      169
    ],
    "phonetic": "JET"
  },
  "gemma": {
    "name": "Gemma",
    "gender": "female",
    "origin": "Latin",
    "rank": 170,
    "meaning": "From the Latin 'gemma', meaning 'gem' or 'jewel'.",
    "tenYearRanks": [
      248,
      255,
      228,
      198,
      208,
      190,
      197,
      177,
      203,
      170
    ],
    "phonetic": "JEM-ah"
  },
  "opal": {
    "name": "Opal",
    "gender": "female",
    "origin": "South Asian",
    "rank": 423,
    "meaning": "From the gemstone.",
    "tenYearRanks": [
      1016,
      848,
      809,
      682,
      649,
      545,
      525,
      486,
      449,
      423
    ],
    "phonetic": "OH-pul"
  },
  "luna": {
    "name": "Luna",
    "gender": "female",
    "origin": "Latin",
    "rank": 27,
    "meaning": "The Latin word for 'moon'.",
    "tenYearRanks": [
      77,
      37,
      23,
      16,
      14,
      11,
      10,
      10,
      13,
      27
    ],
    "phonetic": "LOO-nah"
  },
  "stella": {
    "name": "Stella",
    "gender": "female",
    "origin": "Latin",
    "rank": 52,
    "meaning": "The Latin word for 'star'.",
    "tenYearRanks": [
      45,
      42,
      38,
      40,
      42,
      41,
      40,
      46,
      49,
      52
    ],
    "phonetic": "STEL-ah"
  },
  "iris": {
    "name": "Iris",
    "gender": "female",
    "origin": "Greek",
    "rank": 61,
    "meaning": "From the Greek for 'rainbow'.",
    "tenYearRanks": [
      186,
      149,
      138,
      128,
      127,
      108,
      84,
      78,
      72,
      61
    ],
    "phonetic": "EYE-ris"
  },
  "elio": {
    "name": "Elio",
    "gender": "male",
    "origin": "Italian",
    "rank": 388,
    "meaning": "An Italian name linked to the Greek 'Helios', meaning 'sun', the name of the Greek sun god.",
    "tenYearRanks": [
      2373,
      2051,
      1377,
      1259,
      1078,
      836,
      876,
      646,
      507,
      388
    ],
    "phonetic": "EH-lyo"
  },
  "celeste": {
    "name": "Celeste",
    "gender": "female",
    "origin": "Latin",
    "rank": 188,
    "meaning": "From the Latin 'caelestis', meaning 'heavenly', from 'caelum' ('sky' or 'heaven').",
    "tenYearRanks": [
      493,
      465,
      446,
      374,
      352,
      327,
      292,
      275,
      197,
      188
    ],
    "phonetic": "seh-LEST"
  },
  "willow": {
    "name": "Willow",
    "gender": "female",
    "origin": "English",
    "rank": 44,
    "meaning": "From the willow tree, from the Old English 'welig'.",
    "tenYearRanks": [
      96,
      80,
      60,
      45,
      48,
      39,
      37,
      41,
      41,
      44
    ],
    "phonetic": "WIL-oh"
  },
  "magnolia": {
    "name": "Magnolia",
    "gender": "female",
    "origin": "Latin",
    "rank": 124,
    "meaning": "From the flowering tree, which was named in the early 18th century after the French botanist Pierre Magnol.",
    "tenYearRanks": [
      507,
      384,
      314,
      237,
      176,
      140,
      151,
      144,
      138,
      124
    ],
    "phonetic": "mag-NOH-lee-ah"
  },
  "oakley": {
    "name": "Oakley",
    "gender": "neutral",
    "origin": "English",
    "rank": 156,
    "meaning": "An English surname and place name from the Old English 'āc' (oak) and 'lēah' (clearing), meaning 'oak clearing'.",
    "tenYearRanks": [
      578,
      475,
      389,
      349,
      284,
      193,
      157,
      153,
      157,
      156
    ],
    "phonetic": "OHK-lee"
  },
  "olive": {
    "name": "Olive",
    "gender": "female",
    "origin": "Latin",
    "rank": 197,
    "meaning": "From the Latin 'oliva', meaning 'olive tree'.",
    "tenYearRanks": [
      273,
      256,
      268,
      214,
      196,
      182,
      158,
      180,
      170,
      197
    ],
    "phonetic": "OL-iv"
  }
} as const satisfies Record<string, ShortName>;
