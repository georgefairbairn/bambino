/**
 * Daily short videos (TikTok, Reels, Shorts): sample data. Generated from
 * data/names.json and the SSA files (US ranks 2016-2025) by a one-off script;
 * meanings are the first sentence of the app's meaning. Don't invent figures.
 */
import type { AdName } from '../names';

export type ShortName = AdName & { phonetic: string };

export const SHORT_NAMES = {
  "theodore": {
    "name": "Theodore",
    "gender": "male",
    "origin": "Greek",
    "rank": 4,
    "meaning": "From the Greek name Theodoros meaning gift of God.",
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
    "gender": "neutral",
    "origin": "English",
    "rank": 148,
    "meaning": "Arlo is a name with debated origins, possibly derived from the Old English 'eorl' meaning 'warrior' or 'nobleman,' or from a place name in Ireland mentioned in Edmund Spenser's poem 'The Faerie Queene.'",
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
    "meaning": "Silas is a name with dual possible origins: it may be a Latin form of Silvanus, the Roman god of forests, meaning 'of the forest,' or a short form of the Greek Silvanos.",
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
    "meaning": "Juniper comes from the Latin 'juniperus,' the name of the evergreen shrub known for its aromatic berries and its use in herbal medicine and spiritual purification rituals across many cultures.",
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
    "meaning": "From the Irish word meaning 'freedom' or 'liberty,' this name emerged in early 20th-century Ireland as a symbol of the Irish independence movement.",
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
    "meaning": "The Irish Gaelic equivalent of Joan or Jane, ultimately derived from the Hebrew Yochanan, meaning 'God is gracious.'",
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
    "meaning": "Aoife is a beautiful and ancient Irish name meaning 'beautiful,' 'radiant,' or 'joyful,' derived from the Old Irish word 'aoibh' meaning beauty or pleasure.",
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
    "meaning": "From the hazel tree and the greenish-brown eye color.",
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
    "meaning": "From the climbing evergreen plant, symbolizing fidelity and eternity.",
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
    "meaning": "From the Germanic name Heinrich meaning ruler of the home.",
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
    "meaning": "A French diminutive of Nicole, from the Greek 'Nikolaos' meaning 'victory of the people.'",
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
    "gender": "neutral",
    "origin": "English",
    "rank": 40,
    "meaning": "Madison originated as an Old English surname meaning 'son of Maud' or 'son of Matthew,' with Maud being a form of Mathilda, meaning 'strong in battle.'",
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
    "meaning": "A short form of names like Honora or Eleanor, meaning honor or light.",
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
    "meaning": "An occupational name for someone who plays the harp.",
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
    "meaning": "Frankie is an affectionate diminutive of Frank or Frances, sharing roots in the Germanic Frankish people and the Medieval Latin 'Franciscus,' meaning 'free one' or 'Frenchman.'",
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
    "gender": "neutral",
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
    "meaning": "Mae is a delightful short form of Mary or Margaret, or a variant of the month name May, which itself derives from Maia, the Roman goddess of spring, growth, and fertility.",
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
    "meaning": "Elle is a French word meaning simply 'she' or 'her,' used as a given name for its chic simplicity and feminine elegance.",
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
    "meaning": "From the Irish Gaelic 'ruadhán,' meaning 'little red one,' referring to the red berries of the rowan tree, and also connected to the Old Norse 'reynir' (the rowan tree).",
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
    "meaning": "From the Hebrew name Noach meaning rest or comfort.",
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
    "gender": "neutral",
    "origin": "Celtic",
    "rank": 87,
    "meaning": "One of the most storied names in Western history, Arthur likely comes from the Celtic word 'artos' meaning 'bear,' symbolizing strength and power.",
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
    "meaning": "Noelle is the French feminine form of Noel, from the Latin 'natalis,' meaning 'birth' or 'birthday of the Lord,' and is deeply associated with Christmas.",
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
    "gender": "neutral",
    "origin": "English",
    "rank": 416,
    "meaning": "Taken directly from the Old English word 'holegn,' referring to the holly tree, known for its glossy evergreen leaves and bright red berries that persist through winter.",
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
    "meaning": "Winter is derived from the Old English word 'winter,' referring to the coldest season of the year, which itself comes from the Proto-Germanic 'wentruz,' possibly meaning 'wet season.'",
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
    "gender": "neutral",
    "origin": "Hebrew",
    "rank": 37,
    "meaning": "Gabriel comes from the Hebrew 'Gavri'el,' meaning 'God is my strength' or 'hero of God,' and is the name of the archangel who appears across Jewish, Christian, and Islamic scripture as God's chief messenger.",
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
    "meaning": "Noel comes from the Old French 'nael,' derived from the Latin 'natalis,' meaning 'birth' or 'birthday,' and is traditionally associated with Christmas and the birth of Jesus.",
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
    "meaning": "Derived from the Germanic word 'ermen' meaning whole or universal.",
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
    "meaning": "Originally a surname derived from the French Aveline, meaning wished-for child or hazelnut.",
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
    "meaning": "Possibly from the Greek word for bright or shining light.",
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
    "meaning": "From the Latin word meaning lion.",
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
    "meaning": "Maisie is a Scottish diminutive of Margaret, which comes from the Greek 'margaritēs' meaning 'pearl.'",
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
    "meaning": "From the purple flower name, symbolizing faithfulness and modesty.",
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
    "meaning": "Ellie is a diminutive of names like Eleanor, Elizabeth, or Ellen, most commonly traced to the Greek 'Helene' meaning 'bright' or 'torch.'",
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
    "meaning": "Norah is a variant of Honora (from Latin 'honor') or a short form of Eleanor/Leonora, and has been warmly embraced in Irish culture as a standalone name.",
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
    "meaning": "From the Irish surname O'Reilly meaning courageous or valiant.",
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
    "gender": "neutral",
    "origin": "Greek",
    "rank": 203,
    "meaning": "Stevie is a warm, gender-neutral diminutive of Steven or Stephanie, rooted in the Greek Stephanos, meaning 'crown.'",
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
    "meaning": "Florence derives from the Latin 'Florentia,' meaning 'flourishing' or 'blooming,' rooted in 'flos' (flower).",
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
    "gender": "neutral",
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
    "meaning": "The Latin word for dawn.",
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
    "meaning": "From the Latin word meaning new.",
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
    "meaning": "Zoe is a classic Greek name meaning simply 'life,' one of the most joyful and direct meanings a name can carry.",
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
    "meaning": "Taken from the Old English word 'hopa,' meaning 'trust,' 'expectation,' and 'desire for something good,' Hope is one of the oldest and most beloved virtue names in the English language.",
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
    "meaning": "Asa is an ancient Hebrew name meaning 'healer' or 'physician,' with some scholars also suggesting the meaning 'born at dawn.'",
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
    "meaning": "Daisy comes from the Old English 'dægeseage,' meaning 'day's eye,' because the daisy flower opens its petals at dawn and closes them at dusk.",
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
  }
} as const satisfies Record<string, ShortName>;
