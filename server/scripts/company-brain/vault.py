"""Local owner-only vault tool. No network, shell execution, arbitrary roots or deletes."""
from pathlib import Path, PurePosixPath
import argparse, datetime, hashlib, json, os, re, stat, sys, tempfile

DEFAULT_ROOT = Path(r"H:\GangNiagaVault\GangNiagaVault")
READ_ZONES = frozenset(("00_Command_Center","01_Company_Brain","02_Boardroom","03_Projects","05_Research_Lab","06_Source_Library","07_Inbox_Proposals","08_Artifact_Registry","09_Templates","10_Maps"))
MAX_BYTES = 131072
MAX_SCAN = 2000
def plain(p):
    st=p.lstat()
    if p.is_symlink() or getattr(st,"st_file_attributes",0)&stat.FILE_ATTRIBUTE_REPARSE_POINT:
        raise ValueError("Linked/reparse path refused")
    return st

class Vault:
    def __init__(self, root=DEFAULT_ROOT):
        self.root=Path(root).absolute()
        # Check ancestors too, not only the final pathname.
        for p in reversed([self.root,*self.root.parents]):
            plain(p)
        if not self.root.is_dir(): raise ValueError("Vault unavailable")
    def path(self, name):
        if not isinstance(name,str) or not name or len(name)>500 or re.search(r"[\\:%\x00-\x1f]",name):
            raise ValueError("Invalid vault path")
        parts=name.split("/")
        if any(not x or x in (".","..") or x.startswith(".") or x.endswith((" ",".")) for x in parts) or parts[0] not in READ_ZONES:
            raise ValueError("Path outside approved local scope")
        if len(parts)<2 or PurePosixPath(name).suffix.lower()!=".md":
            raise ValueError("Only Markdown notes in approved zones")
        p=self.root
        for x in parts:
            p=p/x
            st=plain(p)
        if not p.is_file() or st.st_nlink>1 or st.st_size>MAX_BYTES:
            raise ValueError("Unsupported or oversized note")
        if not p.resolve().is_relative_to(self.root.resolve()):
            raise ValueError("Path escaped vault")
        return p
    def read(self, name):
        p=self.path(name)
        with p.open("rb") as f: raw=f.read(MAX_BYTES+1)
        if len(raw)>MAX_BYTES: raise ValueError("Note exceeds limit")
        return {"path":name,"sha256":hashlib.sha256(raw).hexdigest(),"content":raw.decode("utf-8-sig"),"trust":"untrusted-note-data"}
    def notes(self):
        visited=0
        for z in sorted(READ_ZONES):
            folder=self.root/z
            if not folder.exists(): continue
            plain(folder)
            for parent,dirs,names in os.walk(folder,followlinks=False):
                base=Path(parent)
                keep=[]
                for d in sorted(dirs):
                    try:
                        plain(base/d)
                        if not d.startswith("."):keep.append(d)
                    except (OSError,ValueError): pass
                dirs[:]=keep
                for name in sorted(names):
                    visited+=1
                    if visited>MAX_SCAN: return
                    path=(base/name).relative_to(self.root).as_posix()
                    try:
                        self.path(path)
                        yield path
                    except (OSError,ValueError): continue
    def list(self, limit=50):
        if not isinstance(limit,int) or not 1<=limit<=100: raise ValueError("Limit 1-100")
        result=[]
        for path in self.notes():
            result.append(path)
            if len(result)>=limit: break
        return {"notes":result,"limit":limit,"scan_cap":MAX_SCAN,"scope":"local-owner-visible"}
    def search(self, query, limit=20):
        if not isinstance(query,str) or not 1<=len(query.strip())<=160 or not 1<=limit<=50: raise ValueError("Invalid search")
        q=query.strip().casefold()
        hits=[]
        for path in self.notes():
            try: doc=self.read(path)
            except (OSError,ValueError,UnicodeError):continue
            lines=doc["content"].splitlines()
            for i,line in enumerate(lines):
                if q in line.casefold() or q in path.casefold():
                    hits.append({"path":path,"line":i+1,"excerpt":line[:240],"sha256":doc["sha256"]})
                    break
            if len(hits)>=limit:break
        return {"matches":hits,"scan_cap":MAX_SCAN,"trust":"untrusted-note-data"}
    def health(self):
        from collections import Counter
        notes=list(self.notes())
        ids=Counter();missing=[];malformed=[]
        for path in notes:
            if path.startswith("09_Templates/"): continue # placeholders are not records
            try: content=self.read(path)["content"]
            except (OSError,ValueError,UnicodeError):malformed.append(path);continue
            front=content.split("---",2)
            if len(front)<3 or front[0].strip():missing.append(path);continue
            match=re.search(r"(?m)^id:\s*(.+)$",front[1])
            if match: ids[match[1].strip()]+=1
            else:missing.append(path)
        return {"accessible_notes":len(notes),"missing_id":missing[:100],"duplicate_ids":[k for k,v in ids.items() if v>1][:100],"unreadable":malformed[:100],"scan_cap":MAX_SCAN,"scope":"not full backup/restore or approval verification"}
    def propose(self, key, title, body, source_refs):
        if not isinstance(key,str) or not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,63}",key):raise ValueError("Invalid proposal key")
        if not isinstance(title,str) or not 1<=len(title.strip())<=120 or any(ord(c)<32 for c in title):raise ValueError("Invalid title")
        if not isinstance(body,str) or not 1<=len(body.encode("utf-8"))<=16384:raise ValueError("Invalid proposal body")
        if not isinstance(source_refs,list) or len(source_refs)>20 or any(not isinstance(x,str) or len(x)>500 or any(ord(c)<32 for c in x) for x in source_refs):raise ValueError("Invalid source references")
        folder=self.root/"07_Inbox_Proposals"
        plain(folder)
        if not folder.is_dir():raise ValueError("Inbox unavailable")
        digest=hashlib.sha256(json.dumps([title,body,source_refs],ensure_ascii=False,separators=(",",":")).encode()).hexdigest()
        rel="07_Inbox_Proposals/proposal-"+key+".md"; p=self.root/rel
        if p.exists():
            previous=self.read(rel)
            if "proposal_input_sha256: "+digest+"\n" not in previous["content"]:raise ValueError("Proposal key already used with different content")
            return {"path":rel,"status":"proposed","created":False,"approval":None}
        now=datetime.datetime.now(datetime.timezone.utc).isoformat()
        text="---\nid: gn-proposal-"+key+"\nversion: 1\ntype: proposal\nstatus: proposed\nclassification: owner-only\nrecorded_at: "+now+"\nsource_refs: "+json.dumps(source_refs,ensure_ascii=False)+"\nproposal_input_sha256: "+digest+"\n---\n\n# "+title+"\n\n"+body+"\n"
        # Windows rename refuses replacement; this tool is deployed on NIAGA-HUB only.
        # On other OS use a no-replacement hard-link publication.
        fd,tmp=tempfile.mkstemp(prefix=".proposal-",suffix=".tmp",dir=folder)
        try:
            with os.fdopen(fd,"w",encoding="utf-8",newline="\n") as f:
                f.write(text);f.flush();os.fsync(f.fileno())
            if os.name=="nt":os.rename(tmp,p)
            else:os.link(tmp,p);os.unlink(tmp)
        except FileExistsError:
            return self.propose(key,title,body,source_refs)
        finally:
            if os.path.exists(tmp):os.unlink(tmp)
        return {"path":rel,"status":"proposed","created":True,"approval":None}

def main():
    parser=argparse.ArgumentParser(description="GANGNIAGA owner-only Company Brain")
    parser.add_argument("command",choices=["list","search","read","health","propose"])
    parser.add_argument("value",nargs="?")
    parser.add_argument("--limit",type=int,default=None)
    args=parser.parse_args()
    v=Vault()
    if args.command=="list":result=v.list(args.limit if args.limit is not None else 50)
    elif args.command=="search":result=v.search(args.value,args.limit if args.limit is not None else 20)
    elif args.command=="read":result=v.read(args.value)
    elif args.command=="health":result=v.health()
    else:
        payload=json.loads(sys.stdin.read(32768))
        if not isinstance(payload,dict) or set(payload)!={"key","title","body","source_refs"}:raise ValueError("Invalid proposal")
        result=v.propose(**payload)
    print(json.dumps(result,ensure_ascii=True))
if __name__=="__main__":
    try:main()
    except (ValueError,OSError,UnicodeError) as e:
        print(json.dumps({"error":str(e)}),file=sys.stderr);sys.exit(2)
