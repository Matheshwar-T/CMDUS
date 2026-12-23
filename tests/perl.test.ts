import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import type { SyntaxNode } from '../src/engine/types';
import { jsonToPerl } from '../src/toolbox/perl';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const all = (s: string) => flat(explain(s, 'bash').nodes);
const text = (s: string, raw: string) => all(s).find(n => n.raw === raw)?.explanation;

describe('Perl commands', () => {
  it.each([
    'perl app.pl --name x -v', "perl -pe 's/a/b/' a.txt", 'perl -pi -e "x" a.txt', 'perl -i.bak -pe "x" a.txt', 'perl -pi.bak -e "x" a.txt', 'perl -lane "x" a.txt', 'perl -F: -lane "x" a.txt', 'perl -lanF: -e "x" a.txt', 'perl -0777ne "x" a.txt', 'perl -0777 -ne "x"', 'perl -00 -ne "x"', 'perl -0 -ne "x"', 'perl -l0ne "x"', 'perl -0x1Fne "x"', 'perl -CSDA -E "x"', 'perl -C7 a.pl',
    'perl -MList::Util=sum,max -E "x"', 'perl -M-strict a.pl', 'perl -MCPAN -e shell', 'perl -mPOSIX -we "x"', 'perl -d:NYTProf a.pl', 'perl -dt a.pl', 'perl -de 0', 'perl -V', 'perl -V:version', 'perl -wc a.pl', 'perl -Ilib -I local a.pl', 'perl -g -ne "x"', 'perl Makefile.PL PREFIX=/opt',
    'prove', 'prove -lvr t', 'prove -lj4 t/a.t', 'prove -Ilib --state=failed,save', 'prove -b t/ :: --url x', 'cpan -fi Moo', 'cpan .', 'cpan -Ti Moo', 'cpanm -nq Moo', 'cpanm -L local --installdeps .', 'cpanm --no-wget Moo@1.0', 'cpanm -U Moo',
    'carton', 'carton install --deployment --without develop', 'carton exec perl -Ilib a.pl', 'carton exec -- prove -l', 'perldoc -f sprintf', 'perldoc -T List::Util', 'perldoc -v "$_"', 'perltidy -b -bext=/ a.pl', 'perltidy -l=100 -i=2 -ci=4 -nolq a.pl', 'perltidy -l 100 --indent-columns=2 a.pl', 'perlcritic -4 lib', 'perlcritic --severity 3 --theme security lib', 'perlcritic --top 5 a.pl', 'perlcritic --top a.pl',
    'plackup -p 80 -E deployment -s Starman app.psgi', 'plackup -MPlack::App::File -e "x"', 'plackup -R lib,views',
  ])('explains %s', s => {
    for (const env of ['bash', 'cmd', 'powershell'] as const) {
      const n = flat(explain(s, env).nodes);
      expect(n.filter(x => x.confidence === 'unknown').map(x => x.raw), env).toEqual([]);
      for (const x of n) expect(x.raw).toBe(s.slice(x.start, x.end));
    }
  });
  it.each(["perl -ne'print if /x/' a.txt", "perl -i'.bak' -p -e 's/a/b/g' a.txt", "perl -lne'print' a.txt", 'perlbrew install perl-5.42.0 -j5 -Dusethreads --as x', 'perlbrew exec --with 5.42.0 prove -l', 'perlbrew lib create work', 'perlbrew alias -f create a b', 'perlbrew off -s'])('explains %s in Bash', s => {
    expect(all(s).filter(x => x.confidence === 'unknown').map(x => x.raw)).toEqual([]);
    for (const x of all(s)) expect(x.raw).toBe(s.slice(x.start, x.end));
  });
  it('splits letters and values as Perl does', () => {
    const kids = (s: string, raw: string) => all(s).find(n => n.raw === raw)!.children.map(c => c.raw);
    expect(kids('perl -0777ne x', '-0777ne')).toEqual(['0', '777', 'n', 'e']);
    expect(kids('perl -lane x', '-lane')).toEqual(['l', 'a', 'n', 'e']);
    // The e is the ending of -i, not the option -e.
    expect(all('perl -pie x a').find(n => n.raw === '-pie')!.children.at(-1)!.kind).not.toBe('option');
    expect(text("perl -ne'print' a", "'print'")).toContain('Attached value for -e');
    expect(text('ruby -0777ne x', '777')).toContain('-0');
  });
  it('knows script, files and arguments', () => {
    expect(text('perl app.pl -v', '-v')).toContain('program');
    expect(text('perl -v', '-v')).toContain('version');
    expect(text('perl app.pl x', 'app.pl')).toContain('Perl program to run');
    expect(text("perl -ne 'print' a.log", 'a.log')).toContain('file to read');
    expect(text("ruby -ne 'print' a.log", 'a.log')).not.toContain('Ruby program to run');
    expect(text('perl Makefile.PL', 'Makefile.PL')).toContain('Makefile');
    expect(text('prove t/a.t :: -v', '-v')).toContain('test programs');
  });
  it('knows the risks', () => {
    const risks = (s: string) => explain(s, 'bash').risks;
    for (const s of ["perl -pi -e 'x' a", "perl -i.bak -pe 'x' a", 'perltidy -b a.pl']) expect(risks(s), s).toContain('file-modification');
    for (const s of ['cpanm -U Moo', 'perlbrew uninstall x', 'perlbrew lib delete x']) expect(risks(s), s).toContain('data-loss');
    for (const s of ['perldoc -f map', 'perlcritic lib']) expect(risks(s), s).toEqual(['read-only']);
    expect(risks('cpanm Moo')).toEqual(expect.arrayContaining(['network', 'system-modification']));
  });
  it('does not invent options', () => {
    for (const s of ['perl -Q', 'prove --no-such', 'cpanm --no-such', 'perltidy -nope']) expect(all(s).some(n => n.confidence === 'unknown'), s).toBe(true);
  });
});

describe('JSON to Perl', () => {
  it('writes classes', () => {
    expect(jsonToPerl('{"id":1,"firstName":"A","new":null,"home":{"zip":"1"},"tags":[{"n":1.5},{}]}', 'User')).toBe(`use v5.36;

package User {
    sub new ($class, %args) { return bless {%args}, $class }

    sub from_hash ($class, $data) {
        return $class->new(
            id => $data->{'id'},
            first_name => $data->{'firstName'},
            new_ => $data->{'new'},
            home => Home->from_hash($data->{'home'}),
            tags => [map { Tag->from_hash($_) } $data->{'tags'}->@*],
        );
    }

    sub id ($self) { $self->{id} }                 # integer
    sub first_name ($self) { $self->{first_name} } # string
    sub new_ ($self) { $self->{new_} }             # anything
    sub home ($self) { $self->{home} }             # Home
    sub tags ($self) { $self->{tags} }             # array of Tag

    sub TO_JSON ($self) {
        return {
            'id' => $self->{id},
            'firstName' => $self->{first_name},
            'new' => $self->{new_},
            'home' => $self->{home},
            'tags' => $self->{tags},
        };
    }
}

package Home {
    sub new ($class, %args) { return bless {%args}, $class }

    sub from_hash ($class, $data) {
        return $class->new(
            zip => $data->{'zip'},
        );
    }

    sub zip ($self) { $self->{zip} } # string

    sub TO_JSON ($self) {
        return {
            'zip' => $self->{zip},
        };
    }
}

package Tag {
    sub new ($class, %args) { return bless {%args}, $class }

    sub from_hash ($class, $data) {
        return $class->new(
            n => $data->{'n'},
        );
    }

    sub n ($self) { $self->{n} } # number, can be undef

    sub TO_JSON ($self) {
        return {
            'n' => $self->{n},
        };
    }
}

1;
`);
  });
  it('keeps odd keys safe', () => {
    const r = jsonToPerl('{"\'.exit.\'":1,"a\\\\":1,"@x $y":2,"a-b":1,"a_b":2,"1x":3,"":4,"ä":5,"file":{},"o":[{"p":{"z":1}},{"p":null}]}', 'Root');
    expect(r).toContain("$data->{'\\'.exit.\\''}");
    expect(r).toContain("$data->{'a\\\\'}");
    expect(r).toContain('use utf8;');
    expect(r).toContain('a_b2 =>');
    expect(r).toContain('n1x =>');
    expect(r).toContain('package FileModel {');
    expect(r).toContain("p => defined $data->{'p'} ? P->from_hash($data->{'p'}) : undef,");
    expect(() => jsonToPerl('3')).toThrow();
  });
});
