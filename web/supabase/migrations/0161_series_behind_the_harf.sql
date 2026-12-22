-- Behind the Harf, the makhārij video series, is its own series: a series
-- holds one course a term, and tajweed's Term 2 is Ṣifāt. On its own, as a new
-- enum value cannot be used in the batch that adds it; 0162 uses it.
alter type series_t add value if not exists 'behind_the_harf';
